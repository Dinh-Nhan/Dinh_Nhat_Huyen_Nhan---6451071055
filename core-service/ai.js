require('dotenv').config({ path: '../.env' });

// ─── Rule-based classifier (dùng khi không có OpenAI key) ────────────────────
const ruleBasedClassify = (message) => {
  const msg = message.toLowerCase();

  // Spam patterns
  const linkPattern = /(https?:\/\/|bit\.ly|tinyurl|click here|kiếm tiền|free money)/i;
  const scamPattern = /(lừa đảo|scam|hack|crack|miễn phí 100%|trúng thưởng)/i;
  const repeatPattern = /(.{5,})\1{2,}/; // lặp chuỗi >= 3 lần

  if (scamPattern.test(msg)) return { isSpam: true, spamType: 'scam',   intent: 'khác', sentiment: 'tiêu cực' };
  if (linkPattern.test(msg))  return { isSpam: true, spamType: 'link',   intent: 'khác', sentiment: 'tiêu cực' };
  if (repeatPattern.test(msg))return { isSpam: true, spamType: 'repeat', intent: 'khác', sentiment: 'tiêu cực' };

  // Intent patterns
  const pricePattern   = /(giá|bao nhiêu|price|cost|phí|tiền)/i;
  const complainPattern= /(chưa nhận|không nhận|lỗi|hỏng|trả hàng|hoàn tiền|khiếu nại|thất vọng)/i;
  const praisePattern  = /(hay quá|tuyệt|đỉnh|xuất sắc|tốt lắm|cảm ơn|love|thích)/i;

  if (complainPattern.test(msg)) return { isSpam: false, spamType: 'none', intent: 'khiếu nại', sentiment: 'tiêu cực' };
  if (pricePattern.test(msg))    return { isSpam: false, spamType: 'none', intent: 'hỏi giá',   sentiment: 'trung tính' };
  if (praisePattern.test(msg))   return { isSpam: false, spamType: 'none', intent: 'khen',      sentiment: 'tích cực' };

  return { isSpam: false, spamType: 'none', intent: 'khác', sentiment: 'trung tính' };
};

// ─── OpenAI classifier ────────────────────────────────────────────────────────
const classifyWithAI = async (message) => {
  const OpenAI = require('openai');
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const prompt = `Phân tích comment/message Facebook sau và trả về JSON (không có markdown, không có backtick):
Message: "${message}"

Trả về đúng format:
{"isSpam":true/false,"spamType":"none|link|repeat|scam","intent":"hỏi giá|khiếu nại|khen|khác","sentiment":"tích cực|tiêu cực|trung tính"}`;

  const response = await client.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [{ role: 'user', content: prompt }],
    max_tokens: 100,
    temperature: 0.1,
  });

  const raw = response.choices[0].message.content.trim();
  return JSON.parse(raw);
};

// ─── Export: dùng AI nếu có key, fallback sang rule-based ────────────────────
const classifyMessage = async (message) => {
  if (!message || message.trim() === '') {
    return { isSpam: false, spamType: 'none', intent: 'khác', sentiment: 'trung tính' };
  }

  if (process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.startsWith('sk-')) {
    try {
      const result = await classifyWithAI(message);
      console.log(`[AI] OpenAI classify: ${JSON.stringify(result)}`);
      return result;
    } catch (err) {
      console.warn(`[AI] OpenAI failed (${err.message}), falling back to rule-based`);
    }
  }

  const result = ruleBasedClassify(message);
  console.log(`[AI] Rule-based classify: ${JSON.stringify(result)}`);
  return result;
};

module.exports = { classifyMessage };
