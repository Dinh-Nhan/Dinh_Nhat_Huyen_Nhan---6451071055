/**
 * mock-facebook.js
 * Giả lập Facebook gửi webhook events đến webhook-service
 * Chạy: node scripts/mock-facebook.js
 */

const axios = require('axios');

const WEBHOOK_URL = 'http://localhost:3001/webhook';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ─── Tạo event mẫu ────────────────────────────────────────────────────────────
const makeCommentEvent = (commentId, userId, userName, message) => ({
  object: 'page',
  entry: [{
    id: 'page_123456',
    time: Math.floor(Date.now() / 1000),
    changes: [{
      field: 'feed',
      value: {
        item:         'comment',
        comment_id:   commentId,
        post_id:      'post_789',
        message:      message,
        from:         { id: userId, name: userName },
        created_time: Math.floor(Date.now() / 1000),
        verb:         'add',
      },
    }],
  }],
});

// ─── Các kịch bản test ────────────────────────────────────────────────────────
const scenarios = [
  {
    name:    '✅ Hỏi giá (bình thường)',
    payload: makeCommentEvent(`cmt_${Date.now()}`, 'user_001', 'Nguyễn Văn A', 'Shop ơi giá sản phẩm này bao nhiêu vậy?'),
    delay:   2500,
  },
  {
    name:    '✅ Khen sản phẩm',
    payload: makeCommentEvent(`cmt_${Date.now() + 1}`, 'user_002', 'Trần Thị B', 'Sản phẩm hay quá, đỉnh luôn shop ơi!'),
    delay:   2500,
  },
  {
    name:    '✅ Khiếu nại',
    payload: makeCommentEvent(`cmt_${Date.now() + 2}`, 'user_003', 'Lê Văn C', 'Mình chưa nhận được hàng mà đã 1 tuần rồi, hỗ trợ gấp với!'),
    delay:   2500,
  },
  {
    name:    '🟡 Spam nhẹ (link)',
    payload: makeCommentEvent(`cmt_${Date.now() + 3}`, 'user_spam1', 'Spam Bot', 'Kiếm tiền online dễ dàng tại nhà https://spam-link.com click ngay!!!'),
    delay:   2500,
  },
  {
    name:    '🔴 Scam rõ ràng',
    payload: makeCommentEvent(`cmt_${Date.now() + 4}`, 'user_spam2', 'Scammer', 'Trúng thưởng 10 triệu miễn phí 100% click vào đây để nhận!'),
    delay:   2500,
  },
];

// ─── Test blacklist: spam lặp lại 3 lần cùng user ────────────────────────────
const repeatSpamScenarios = [1, 2, 3].map((i) => ({
  name:    `🔁 Repeat spam #${i}/3 (user_repeat)`,
  payload: makeCommentEvent(
    `cmt_repeat_${i}_${Date.now()}`,
    'user_repeat_999',
    'Repeat Spammer',
    'Mua ngay mua ngay mua ngay giảm giá sốc mua ngay!!!'
  ),
  delay: 1500,
}));

// ─── Gửi event ────────────────────────────────────────────────────────────────
const sendEvent = async (name, payload) => {
  process.stdout.write(`\n📤 Sending [${name}]... `);
  try {
    const res = await axios.post(WEBHOOK_URL, payload, {
      headers: { 'Content-Type': 'application/json' },
      timeout: 5000,
    });
    console.log(`HTTP ${res.status} ✅`);
  } catch (err) {
    if (err.code === 'ECONNREFUSED') {
      console.log('❌ Connection refused — is webhook-service running on port 3001?');
    } else {
      console.log(`❌ ${err.message}`);
    }
  }
};

// ─── Main ─────────────────────────────────────────────────────────────────────
const run = async () => {
  console.log('═'.repeat(60));
  console.log('  🎭 Mock Facebook Webhook — Test Runner');
  console.log('═'.repeat(60));
  console.log(`  Target: ${WEBHOOK_URL}`);
  console.log('═'.repeat(60));

  // Chạy các scenario chính
  for (const s of scenarios) {
    await sendEvent(s.name, s.payload);
    await sleep(s.delay);
  }

  // Test blacklist
  console.log('\n─── Blacklist test: gửi spam 3 lần từ cùng 1 user ───');
  for (const s of repeatSpamScenarios) {
    await sendEvent(s.name, s.payload);
    await sleep(s.delay);
  }

  console.log('\n' + '═'.repeat(60));
  console.log('  ✅ All scenarios sent! Check terminal logs above.');
  console.log('═'.repeat(60));
};

run();
