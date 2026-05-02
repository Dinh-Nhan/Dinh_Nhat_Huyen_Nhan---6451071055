// In-memory store (thay bằng Redis/DB trong production)

// Map<eventId, { status, updatedAt }>
const statusMap = new Map();

// Map<userId, timestamp[]> — lưu thời điểm spam trong 24h
const spamLog   = new Map();

const WINDOW_MS       = 24 * 60 * 60 * 1000; // 24 giờ
const SPAM_THRESHOLD  = 3;                    // spam >= 3 lần → blacklist

// ─── Cập nhật trạng thái event ───────────────────────────────────────────────
// Trạng thái: received → processed → replied | failed
const updateStatus = (eventId, status) => {
  statusMap.set(eventId, { status, updatedAt: Date.now() });
  console.log(`[Tracker] 📝 Event ${eventId} → ${status}`);
};

const getStatus = (eventId) => statusMap.get(eventId);

// ─── Ghi nhận spam và kiểm tra blacklist ─────────────────────────────────────
const recordSpam = (userId) => {
  const now    = Date.now();
  const recent = (spamLog.get(userId) || []).filter(t => now - t < WINDOW_MS);
  recent.push(now);
  spamLog.set(userId, recent);
  console.log(`[Tracker] ⚠️  Spam count for ${userId}: ${recent.length}x in 24h`);
  return recent.length;
};

const isBlacklisted = (userId) => {
  const now    = Date.now();
  const recent = (spamLog.get(userId) || []).filter(t => now - t < WINDOW_MS);
  return recent.length >= SPAM_THRESHOLD;
};

// ─── Ghi nhận xử lý thất bại ─────────────────────────────────────────────────
const failedLog = [];

const recordFailure = (event, error) => {
  failedLog.push({ event, error, failedAt: Date.now() });
  console.error(`[Tracker] ❌ Failure recorded for event ${event.id}: ${error}`);
};

module.exports = { updateStatus, getStatus, recordSpam, isBlacklisted, recordFailure };
