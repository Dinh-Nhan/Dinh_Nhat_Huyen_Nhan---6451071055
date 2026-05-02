const axios = require('axios');
require('dotenv').config({ path: '../.env' });

const FB_BASE = 'https://graph.facebook.com/v19.0';
const TOKEN   = process.env.FB_PAGE_ACCESS_TOKEN;

// Mock mode khi chưa có token thật
const IS_MOCK = !TOKEN || TOKEN === 'mock';

if (IS_MOCK) {
  console.log('[FB API] ⚠️  Running in MOCK mode (set FB_PAGE_ACCESS_TOKEN to enable real calls)');
}

// ─── Ẩn comment (spam nhẹ) ───────────────────────────────────────────────────
const hideComment = async (commentId) => {
  if (IS_MOCK) {
    console.log(`[FB API MOCK] 🙈 Hide comment: ${commentId}`);
    return { success: true, mock: true };
  }
  const res = await axios.post(`${FB_BASE}/${commentId}`, null, {
    params: { is_hidden: true, access_token: TOKEN },
  });
  console.log(`[FB API] 🙈 Hidden comment: ${commentId}`);
  return res.data;
};

// ─── Xóa comment (scam / link độc hại) ───────────────────────────────────────
const deleteComment = async (commentId) => {
  if (IS_MOCK) {
    console.log(`[FB API MOCK] 🗑️  Delete comment: ${commentId}`);
    return { success: true, mock: true };
  }
  const res = await axios.delete(`${FB_BASE}/${commentId}`, {
    params: { access_token: TOKEN },
  });
  console.log(`[FB API] 🗑️  Deleted comment: ${commentId}`);
  return res.data;
};

// ─── Reply comment ────────────────────────────────────────────────────────────
const replyComment = async (commentId, message) => {
  if (IS_MOCK) {
    console.log(`[FB API MOCK] 💬 Reply to ${commentId}:`);
    console.log(`              "${message}"`);
    return { success: true, mock: true };
  }
  const res = await axios.post(`${FB_BASE}/${commentId}/comments`, null, {
    params: { message, access_token: TOKEN },
  });
  console.log(`[FB API] 💬 Replied to: ${commentId}`);
  return res.data;
};

// ─── Block user khỏi Page ─────────────────────────────────────────────────────
const blockUser = async (pageId, userId) => {
  if (IS_MOCK) {
    console.log(`[FB API MOCK] 🚫 Block user ${userId} on page ${pageId}`);
    return { success: true, mock: true };
  }
  const res = await axios.post(`${FB_BASE}/${pageId}/blocked`, null, {
    params: { user: userId, access_token: TOKEN },
  });
  console.log(`[FB API] 🚫 Blocked user: ${userId}`);
  return res.data;
};

module.exports = { hideComment, deleteComment, replyComment, blockUser };
