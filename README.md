# Facebook Page Manager — Distributed System
### Bài 2: Xử lý thời gian thực với Webhook và Kafka

---

## Kiến trúc

```
Facebook (hoặc mock-facebook.js)
        │  HTTP POST
        ▼
┌─────────────────────┐
│   webhook-service   │  port 3001
│  - Verify signature │
│  - Normalize event  │
│  - Publish to Kafka │
└────────┬────────────┘
         │  topic: raw_events
         ▼
    [ Kafka ]
         │
         ▼
┌─────────────────────┐
│    core-service     │
│  - Consume events   │
│  - AI classify      │  ← OpenAI hoặc rule-based fallback
│  - Spam detection   │
│  - Auto reply       │
│  - Blacklist        │
│  - Track status     │
└─────────────────────┘
         │  on error
         ▼
   topic: send_failed  (Retry Service)
```

---

## Yêu cầu hệ thống

| Tool | Version |
|------|---------|
| Node.js | >= 18 |
| Docker + Docker Compose | bất kỳ |
| npm | >= 9 |

---

## Cấu hình (.env)

File `.env` nằm ở thư mục gốc `facebook-page-manager/`.

```env
# ── Kafka ─────────────────────────────────────────────────────
KAFKA_BROKER=localhost:9092
KAFKA_TOPIC=raw_events

# ── Webhook Service ───────────────────────────────────────────
PORT=3001

# Chuỗi bất kỳ, phải khớp khi đăng ký Callback URL trên Facebook
FB_VERIFY_TOKEN=my_secret_verify_token_2024

# Lấy từ: Facebook App Dashboard → Settings → Basic → App Secret
# Để "your_app_secret_here" nếu chưa có → bỏ qua verify signature
FB_APP_SECRET=your_app_secret_here

# ── Facebook API ──────────────────────────────────────────────
# "mock" → giả lập, không gọi Facebook thật
# Thay bằng token thật khi có tài khoản developer
FB_PAGE_ACCESS_TOKEN=mock

# ── AI ────────────────────────────────────────────────────────
# Để trống → dùng rule-based classifier (không cần API key)
# Điền sk-... → dùng OpenAI GPT-4o-mini
OPENAI_API_KEY=
```

### Các chế độ chạy

| Cấu hình | Hành vi |
|----------|---------|
| `FB_PAGE_ACCESS_TOKEN=mock` | Giả lập hide/delete/reply, không gọi Facebook |
| `FB_PAGE_ACCESS_TOKEN=<token thật>` | Gọi Facebook Graph API thật |
| `OPENAI_API_KEY=` (để trống) | Dùng rule-based classifier |
| `OPENAI_API_KEY=sk-...` | Dùng GPT-4o-mini để classify |

---

## Cài đặt và chạy

### Bước 1: Khởi động Kafka

```bash
cd facebook-page-manager
docker-compose up -d
```

Kiểm tra Kafka đã sẵn sàng:
```bash
docker logs kafka 2>&1 | grep "started"
# Kết quả mong đợi: [KafkaServer id=1] started
```

### Bước 2: Cài dependencies

```bash
# Webhook service
cd webhook-service
npm install

# Core service
cd ../core-service
npm install
```

### Bước 3: Chạy services (mỗi service 1 terminal)

**Terminal 1 — Webhook Service:**
```bash
cd facebook-page-manager/webhook-service
npm start
# → [Webhook Service] 🚀 Running on http://localhost:3001
```

**Terminal 2 — Core Service:**
```bash
cd facebook-page-manager/core-service
npm start
# → [Kafka] ✅ Consumer listening on topic: raw_events
```

### Bước 4: Chạy mock test

**Terminal 3:**
```bash
cd facebook-page-manager/core-service
node scripts/mock-facebook.js
```

---

## Kết quả mong đợi (mock mode)

```
[Core] 📥 Event [comment] id=cmt_xxx
[Core]    from: Nguyễn Văn A (user_001)
[Core]    msg : "Shop ơi giá sản phẩm này bao nhiêu vậy?"
[AI] Rule-based classify: {"isSpam":false,"intent":"hỏi giá","sentiment":"trung tính"}
[FB API MOCK] 💬 Reply to cmt_xxx:
              "Xin chào Nguyễn Văn A! Bạn vui lòng inbox..."
[Tracker] 📝 Event cmt_xxx → replied

[Core] 📥 Event [comment] id=cmt_yyy
[Core]    msg : "Kiếm tiền online https://spam-link.com"
[AI] Rule-based classify: {"isSpam":true,"spamType":"link"}
[FB API MOCK] 🗑️  Delete comment: cmt_yyy

[Core] 📥 Event [comment] from=Repeat Spammer (lần 3)
[Tracker] ⚠️  Spam count for user_repeat_999: 3x in 24h
[Core] 🔴 REPEAT spam x3 → blacklist user user_repeat_999
```

---

## Đăng ký webhook thật với Facebook (khi có tài khoản)

1. Tạo app tại https://developers.facebook.com
2. Expose port 3001 ra internet: `ngrok http 3001`
3. Vào app → **Webhooks** → **Add Subscriptions** → Page
   - Callback URL: `https://xxx.ngrok-free.app/webhook`
   - Verify Token: giá trị `FB_VERIFY_TOKEN` trong `.env`
4. Lấy Page Access Token từ Graph API Explorer
5. Cập nhật `.env`:
   ```env
   FB_APP_SECRET=<app secret thật>
   FB_PAGE_ACCESS_TOKEN=<page token thật>
   ```
6. Subscribe page:
   ```bash
   curl -X POST "https://graph.facebook.com/v19.0/<PAGE_ID>/subscribed_apps" \
     -d "subscribed_fields=feed,messages" \
     -d "access_token=<PAGE_ACCESS_TOKEN>"
   ```

---

## Cấu trúc thư mục

```
facebook-page-manager/
├── .env                          ← Cấu hình toàn bộ hệ thống
├── docker-compose.yml            ← Kafka + Zookeeper
├── webhook-service/
│   ├── package.json
│   ├── index.js                  ← HTTP server, nhận + normalize event
│   └── kafka.js                  ← Kafka producer
└── core-service/
    ├── package.json
    ├── index.js                  ← Pipeline xử lý chính
    ├── kafka.js                  ← Kafka consumer
    ├── ai.js                     ← AI classify (OpenAI + rule-based fallback)
    ├── facebookApi.js            ← Graph API calls (mock + real)
    ├── eventTracker.js           ← Trạng thái event + blacklist
    └── scripts/
        └── mock-facebook.js      ← Giả lập Facebook gửi webhook
```
