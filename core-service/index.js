const { connectConsumer }                              = require('./kafka');
const { classifyMessage }                              = require('./ai');
const { hideComment, deleteComment, replyComment, blockUser } = require('./facebookApi');
const { updateStatus, recordSpam, isBlacklisted, recordFailure } = require('./eventTracker');
require('dotenv').config({ path: '../.env' });

// ─── Auto-reply templates theo intent ────────────────────────────────────────
const buildReply = (intent, fromName) => {
  switch (intent) {
    case 'hỏi giá':
      return `Xin chào ${fromName}! Bạn vui lòng inbox để được tư vấn giá chi tiết nhé 😊`;
    case 'khiếu nại':
      return `Xin lỗi vì sự bất tiện này ${fromName}! Đội hỗ trợ sẽ liên hệ bạn trong thời gian sớm nhất ạ 🙏`;
    case 'khen':
      return `Cảm ơn ${fromName} đã ủng hộ! Chúc bạn một ngày tốt lành ❤️`;
    default:
      return null; // không auto reply với intent "khác"
  }
};

// ─── Pipeline xử lý 1 event ───────────────────────────────────────────────────
const processEvent = async (event, kafkaProducer) => {
  const { id, type, commentId, fromId, fromName, message, pageId } = event;

  console.log(`\n${'─'.repeat(60)}`);
  console.log(`[Core] 📥 Event [${type}] id=${id}`);
  console.log(`[Core]    from: ${fromName} (${fromId})`);
  console.log(`[Core]    msg : "${message}"`);

  // 1. Đánh dấu received
  updateStatus(id, 'received');

  // Chỉ xử lý comment và message
  if (!['comment', 'message'].includes(type)) {
    console.log(`[Core] ⏭️  Skipping non-comment/message event`);
    updateStatus(id, 'processed');
    return;
  }

  // 2. Kiểm tra blacklist → không xử lý tiếp
  if (isBlacklisted(fromId)) {
    console.log(`[Core] 🚫 User ${fromId} is blacklisted → skip`);
    updateStatus(id, 'processed');
    return;
  }

  // 3. Phân loại bằng AI (hoặc rule-based fallback)
  let classification;
  try {
    classification = await classifyMessage(message);
    updateStatus(id, 'processed');
  } catch (err) {
    console.error('[Core] ❌ Classification error:', err.message);
    updateStatus(id, 'failed');
    recordFailure(event, err.message);

    // Publish send_failed → Retry Service có thể pick up
    await kafkaProducer.send({
      topic: 'send_failed',
      messages: [{
        value: JSON.stringify({ ...event, error: err.message, failedAt: Date.now() }),
      }],
    });
    return;
  }

  const { isSpam, spamType, intent, sentiment } = classification;

  // 4. Ra quyết định tự động
  try {
    if (isSpam) {
      // ── Spam handling ──────────────────────────────────────────────────────
      const spamCount = recordSpam(fromId);

      if (spamType === 'scam' || spamType === 'link') {
        // Link độc hại / scam → xóa ngay + queue review thủ công
        console.log(`[Core] 🔴 SCAM/LINK spam → delete comment + manual review queue`);
        await deleteComment(commentId || id);

      } else if (spamCount >= 3) {
        // Spam lặp lại >= 3 lần trong 24h → blacklist nội bộ
        console.log(`[Core] 🔴 REPEAT spam x${spamCount} → blacklist user ${fromId}`);
        // Uncomment dòng dưới khi có FB token thật để block thật trên Facebook:
        // await blockUser(pageId, fromId);

      } else {
        // Spam nhẹ → chỉ ẩn comment
        console.log(`[Core] 🟡 SOFT spam (${spamType}) → hide comment`);
        await hideComment(commentId || id);
      }

    } else {
      // ── Non-spam: auto reply theo intent ──────────────────────────────────
      console.log(`[Core] 🟢 Not spam → intent=${intent}, sentiment=${sentiment}`);

      const reply = buildReply(intent, fromName);

      if (reply && commentId) {
        await replyComment(commentId, reply);
        updateStatus(id, 'replied');
      } else {
        console.log(`[Core] ℹ️  No auto-reply for intent="${intent}" or missing commentId`);
        updateStatus(id, 'processed');
      }
    }
  } catch (err) {
    console.error('[Core] ❌ Facebook API error:', err.message);
    updateStatus(id, 'failed');
    recordFailure(event, err.message);

    // Publish send_failed → Retry Service
    await kafkaProducer.send({
      topic: 'send_failed',
      messages: [{
        value: JSON.stringify({ ...event, error: err.message, failedAt: Date.now() }),
      }],
    });
  }
};

// ─── Start ────────────────────────────────────────────────────────────────────
const start = async () => {
  console.log('[Core Service] 🚀 Starting...');
  await connectConsumer(processEvent);
  console.log('[Core Service] ✅ Ready and consuming events');
};

start().catch((err) => {
  console.error('[Core Service] Fatal error:', err.message);
  process.exit(1);
});
