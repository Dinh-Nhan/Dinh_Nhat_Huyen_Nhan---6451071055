const express = require('express');
const crypto = require('crypto');
const { connectProducer, publishEvent } = require('./kafka');
require('dotenv').config({ path: '../.env' });

const app = express();
app.use(express.json());

// ─── Bước 1: Facebook verify webhook (GET) ────────────────────────────────────
// Facebook gọi GET này khi bạn đăng ký Callback URL trên Developer Console
app.get('/webhook', (req, res) => {
  const mode      = req.query['hub.mode'];
  const token     = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === process.env.FB_VERIFY_TOKEN) {
    console.log('[Webhook] ✅ Facebook verified successfully');
    return res.status(200).send(challenge);
  }

  console.warn('[Webhook] ❌ Verify token mismatch');
  res.sendStatus(403);
});

// ─── Xác thực chữ ký X-Hub-Signature-256 từ Facebook ────────────────────────
const verifySignature = (req) => {
  const signature = req.headers['x-hub-signature-256'];
  if (!signature) return false;

  const expected = 'sha256=' + crypto
    .createHmac('sha256', process.env.FB_APP_SECRET || '')
    .update(JSON.stringify(req.body))
    .digest('hex');

  try {
    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expected)
    );
  } catch {
    return false;
  }
};

// ─── Normalize payload Facebook → schema chuẩn ───────────────────────────────
// Comment và Message có cấu trúc khác nhau → normalize về 1 schema để Core xử lý
const normalizeEvent = (entry) => {
  const normalized = [];

  for (const change of entry.changes || []) {
    const { field, value } = change;

    // Feed: comment
    if (field === 'feed' && value.item === 'comment') {
      normalized.push({
        id:          value.comment_id || `${value.post_id}_${Date.now()}`,
        type:        'comment',
        pageId:      entry.id,
        postId:      value.post_id,
        commentId:   value.comment_id,
        fromId:      value.from?.id,
        fromName:    value.from?.name || 'Unknown',
        message:     value.message || '',
        verb:        value.verb,       // add | remove | edited
        createdTime: value.created_time,
        receivedAt:  Date.now(),
        status:      'received',
      });
    }

    // Feed: post
    if (field === 'feed' && value.item === 'post') {
      normalized.push({
        id:          value.post_id,
        type:        'post',
        pageId:      entry.id,
        postId:      value.post_id,
        fromId:      value.from?.id,
        fromName:    value.from?.name || 'Unknown',
        message:     value.message || '',
        verb:        value.verb,
        createdTime: value.created_time,
        receivedAt:  Date.now(),
        status:      'received',
      });
    }

    // Messenger message
    if (field === 'messages') {
      normalized.push({
        id:          value.mid || `msg_${Date.now()}`,
        type:        'message',
        pageId:      entry.id,
        fromId:      value.sender?.id,
        fromName:    value.sender?.name || 'Unknown',
        message:     value.message?.text || '',
        createdTime: value.timestamp,
        receivedAt:  Date.now(),
        status:      'received',
      });
    }
  }

  return normalized;
};

// ─── Bước 2: Nhận webhook từ Facebook (POST) ─────────────────────────────────
app.post('/webhook', async (req, res) => {
  // Xác thực chữ ký (chỉ cần khi FB_APP_SECRET có giá trị thật)
  if (process.env.FB_APP_SECRET && process.env.FB_APP_SECRET !== 'your_app_secret_here') {
    if (!verifySignature(req)) {
      console.warn('[Webhook] ❌ Invalid signature, rejected');
      return res.sendStatus(403);
    }
  }

  if (req.body.object !== 'page') return res.sendStatus(404);

  // Trả 200 NGAY để Facebook không retry
  res.sendStatus(200);

  // Xử lý bất đồng bộ sau khi đã trả 200
  try {
    for (const entry of req.body.entry || []) {
      const events = normalizeEvent(entry);
      for (const event of events) {
        await publishEvent(event);
      }
    }
  } catch (err) {
    console.error('[Webhook] ❌ Error processing:', err.message);
  }
});

// ─── Healthcheck ──────────────────────────────────────────────────────────────
app.get('/health', (_, res) => res.json({ status: 'ok', service: 'webhook-service' }));

// ─── Start ────────────────────────────────────────────────────────────────────
const start = async () => {
  await connectProducer();
  const PORT = process.env.PORT || 3001;
  app.listen(PORT, () => {
    console.log(`[Webhook Service] 🚀 Running on http://localhost:${PORT}`);
    console.log(`[Webhook Service]    GET  /webhook  ← Facebook verify`);
    console.log(`[Webhook Service]    POST /webhook  ← Facebook events`);
  });
};

start().catch((err) => {
  console.error('[Webhook Service] Fatal error:', err.message);
  process.exit(1);
});
