# ReplyIQ — Consolidated Customer Response & AI Drafting

## What This Does

ReplyIQ consolidates inbound customer messages from **Email, WhatsApp, and SMS** into a
single admin To-Do Queue. When a message arrives via webhook, the AI engine reads it,
matches it against your Knowledge Base, and instantly drafts a personalized reply.
A human agent reviews the draft, edits if needed, and clicks **Send** — all from one panel.

---

## Setup & Run (3 commands)

```bash
cd replyiq
npm install
npm start
```

Open → **http://localhost:3000**

---

## Login Credentials

| Role   | Email                  | Password   |
|--------|------------------------|------------|
| Admin  | admin@replyiq.io       | admin123   |
| Agent  | agent@replyiq.io       | agent123   |

---

## App Features

### 1. To-Do Queue
- All incoming messages land here with AI-drafted replies
- Filter by status: Pending / Sent / Resolved
- Filter by channel: Email / WhatsApp / SMS
- Click any card → side panel opens with full thread

### 2. Detail Panel
- View original customer message
- See which KB entries the AI used
- Edit the AI draft directly
- Approve & Send / Resolve / Regenerate draft

### 3. Knowledge Base
- Pre-loaded with 6 entries (Refund, Shipping, Warranty, etc.)
- Add / Edit / Delete entries
- AI uses these to generate accurate drafts

### 4. Test Simulator (no real Twilio needed)
- Send fake Email, WhatsApp, SMS webhooks from the browser
- Preset messages: Refund, Track order, Password reset, Warranty, Cancellation
- Watch messages appear in the queue in real time

### 5. Dashboard
- Stats: Total / Pending / Sent / KB Entries
- Recent pending messages at a glance

---

## Webhook Endpoints

These are the URLs you register in Twilio / SendGrid / Meta:

### Email  (SendGrid Inbound Parse)
```
POST http://your-domain.com/webhooks/email
```
Body (JSON):
```json
{
  "from": "customer@example.com",
  "fromName": "John Doe",
  "subject": "Question about my order",
  "text": "Hi, I want to return my product..."
}
```

### WhatsApp  (Twilio)
```
POST http://your-domain.com/webhooks/whatsapp
```
Body (Twilio format — sent automatically):
```
From=whatsapp:+919876543210
ProfileName=Rahul Sharma
Body=Hi, can I get a refund?
```

### SMS  (Twilio)
```
POST http://your-domain.com/webhooks/sms
```
Body (Twilio format):
```
From=+919876543210
Body=Where is my order?
```

---

## REST API (for integration/testing)

All routes require:  `Authorization: Bearer <token>`
Get token from:      `POST /api/auth/login`

| Method | Endpoint                      | What it does              |
|--------|-------------------------------|---------------------------|
| POST   | /api/auth/login               | Login, get token          |
| GET    | /api/queue                    | Get all messages          |
| GET    | /api/queue?status=pending     | Filter by status          |
| GET    | /api/queue?channel=whatsapp   | Filter by channel         |
| GET    | /api/queue/:id                | Get single message        |
| PATCH  | /api/queue/:id/draft          | Update edited draft       |
| POST   | /api/queue/:id/send           | Approve & send reply      |
| POST   | /api/queue/:id/resolve        | Mark resolved             |
| POST   | /api/queue/:id/regenerate     | Regenerate AI draft       |
| DELETE | /api/queue/:id                | Delete message            |
| GET    | /api/kb                       | Get all KB entries        |
| POST   | /api/kb                       | Add KB entry              |
| PUT    | /api/kb/:id                   | Update KB entry           |
| DELETE | /api/kb/:id                   | Delete KB entry           |
| GET    | /api/stats                    | Dashboard stats           |

---

## Connect Real Twilio (Production)

In `server.js`, find the `app.post('/api/queue/:id/send')` route and add:

```javascript
// For WhatsApp / SMS (Twilio):
const twilio = require('twilio');
const client = twilio(process.env.TWILIO_SID, process.env.TWILIO_TOKEN);

if (msg.channel === 'whatsapp') {
  await client.messages.create({
    from: 'whatsapp:' + process.env.TWILIO_WA_NUMBER,
    to:   msg.from,
    body: msg.editedDraft
  });
}

// For Email (Resend/SendGrid):
// const resend = require('resend');
// await resend.emails.send({ from: '...', to: msg.from, subject: 'Re: ' + msg.subject, text: msg.editedDraft });
```

Create a `.env` file:
```
TWILIO_SID=ACxxxxxxxxxxxxxxxx
TWILIO_TOKEN=your_auth_token
TWILIO_WA_NUMBER=+1234567890
OPENAI_API_KEY=sk-...           # optional, for real AI drafts
PORT=3000
```

---

## Swap in Real AI (OpenAI)

Replace the `generateDraft()` function in `server.js` with:

```javascript
const OpenAI = require('openai');
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

async function generateDraft(customerMessage) {
  const context = kbEntries.map(k => `${k.title}: ${k.content}`).join('\n\n');
  const completion = await openai.chat.completions.create({
    model: 'gpt-4o',
    messages: [
      { role: 'system', content: `You are a helpful customer support agent. Use ONLY the knowledge base below to answer. Be concise and empathetic.\n\nKNOWLEDGE BASE:\n${context}` },
      { role: 'user', content: customerMessage }
    ]
  });
  return { draft: completion.choices[0].message.content, sources: [] };
}
```

---

## Deploy to Railway (Free)

```bash
npm install -g @railway/cli
railway login
railway init
railway up
```

Or deploy to **Render.com**:
1. Push this folder to GitHub
2. New Web Service → connect repo
3. Build: `npm install`, Start: `node server.js`
4. Add environment variables in dashboard

---

## File Structure

```
replyiq/
├── server.js          ← Express backend (all routes + AI engine)
├── package.json
├── README.md
└── public/
    └── index.html     ← Full admin panel (login + dashboard + queue + KB)
```

---

## Note on Data Storage

Currently uses **in-memory storage** — data resets on server restart.
To persist data, replace the in-memory arrays with MongoDB:

```bash
npm install mongoose
```

Then connect in `server.js`:
```javascript
const mongoose = require('mongoose');
mongoose.connect(process.env.MONGODB_URI);
```
