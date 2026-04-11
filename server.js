const express = require('express');
const cors = require('cors');
const path = require('path');
const crypto = require('crypto');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// ══════════════════════════════════════════
//  IN-MEMORY DATA STORE
// ══════════════════════════════════════════
let messages = [];
let sessions = {};

const agents = [
  { id: 'a1', name: 'Admin User',    email: 'admin@replyiq.io', password: 'admin123', role: 'admin' },
  { id: 'a2', name: 'Support Agent', email: 'agent@replyiq.io', password: 'agent123', role: 'agent' },
];

let kbEntries = [
  {
    id: uid('kb'), title: 'Refund Policy', category: 'Billing',
    content: 'We offer full refunds within 30 days of purchase. After 30 days, store credit is provided. To request a refund, email support with your order ID. Refunds are processed within 3-5 business days.',
    createdAt: new Date()
  },
  {
    id: uid('kb'), title: 'Shipping & Delivery', category: 'Orders',
    content: 'Standard shipping takes 5-7 business days. Express shipping (1-2 days) costs ₹199 extra. Orders above ₹999 qualify for free standard shipping. Tracking details are emailed once the order ships.',
    createdAt: new Date()
  },
  {
    id: uid('kb'), title: 'Product Warranty', category: 'Products',
    content: 'All products include a 1-year manufacturer warranty covering hardware defects. Physical damage, water damage, and misuse are not covered. For warranty claims, share your order ID and photos of the defect.',
    createdAt: new Date()
  },
  {
    id: uid('kb'), title: 'Password Reset', category: 'Account',
    content: 'To reset your password: go to the login page, click Forgot Password, enter your registered email, and follow the link sent to your inbox. The link expires in 24 hours. Check spam if not received.',
    createdAt: new Date()
  },
  {
    id: uid('kb'), title: 'Payment Methods', category: 'Billing',
    content: 'We accept Visa, Mastercard, UPI, NetBanking, Paytm, and GPay. EMI is available on orders above ₹5000 via select banks. For failed payments, retry after 10 minutes or try a different method.',
    createdAt: new Date()
  },
  {
    id: uid('kb'), title: 'Cancellation Policy', category: 'Orders',
    content: 'Orders can be cancelled within 2 hours of placement for a full refund. After 2 hours, cancellation is not possible if the item is already dispatched. Contact support immediately with your order ID to request cancellation.',
    createdAt: new Date()
  },
];

// ══════════════════════════════════════════
//  HELPER FUNCTIONS
// ══════════════════════════════════════════
function uid(prefix = '') {
  return (prefix ? prefix + '_' : '') + crypto.randomBytes(6).toString('hex');
}

function timeAgo(date) {
  const diff = Date.now() - new Date(date).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1)  return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24)  return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

// ══════════════════════════════════════════
//  AI DRAFT ENGINE  (keyword-based RAG simulation)
//  Replace generateDraft() body with OpenAI call
//  if you have an OPENAI_API_KEY in .env
// ══════════════════════════════════════════
function rankKB(text) {
  const lower = text.toLowerCase();
  return kbEntries
    .map(kb => {
      const haystack = (kb.title + ' ' + kb.content + ' ' + kb.category).toLowerCase();
      const words = lower.replace(/[^a-z0-9 ]/g, '').split(/\s+/).filter(w => w.length > 3);
      const score = words.reduce((acc, w) => acc + (haystack.includes(w) ? 1 : 0), 0);
      return { kb, score };
    })
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map(x => x.kb);
}

function generateDraft(customerMessage) {
  const text = customerMessage.toLowerCase();
  const matched = rankKB(customerMessage);
  const context = matched.map(k => k.content).join(' ');

  let draft = '';

  if (/refund|return|money back|reimburs/.test(text)) {
    draft = `Hi there,\n\nThank you for reaching out about a refund. Here's what you need to know:\n\n${matched[0]?.content || 'We offer refunds within 30 days of purchase.'}\n\nPlease reply with your order ID and we'll process this right away.\n\nWarm regards,\nSupport Team`;

  } else if (/ship|deliver|track|dispatch|arriv|courier/.test(text)) {
    draft = `Hi there,\n\nThank you for your message! Regarding your delivery inquiry:\n\n${matched[0]?.content || 'Standard shipping takes 5-7 business days.'}\n\nCould you share your order ID so I can pull up the exact tracking details for you?\n\nWarm regards,\nSupport Team`;

  } else if (/password|login|sign.?in|account|access|forgot/.test(text)) {
    draft = `Hi there,\n\nNo worries — here's how to reset your password:\n\n1. Go to the login page\n2. Click "Forgot Password"\n3. Enter your registered email address\n4. Check your inbox for the reset link (valid 24 hours)\n\nIf you still can't access your account, reply with your registered email and we'll sort it out manually.\n\nWarm regards,\nSupport Team`;

  } else if (/pay|payment|invoice|bill|charge|emi|upi|transaction/.test(text)) {
    draft = `Hi there,\n\nThank you for contacting us about a payment matter. Here's some helpful information:\n\n${matched[0]?.content || 'We accept UPI, Cards, NetBanking, and Wallets.'}\n\nIf you're facing a specific issue, please share your order ID or transaction reference and we'll investigate right away.\n\nWarm regards,\nSupport Team`;

  } else if (/warranty|broken|defect|damage|repair|fault|not.?work/.test(text)) {
    draft = `Hi there,\n\nI'm sorry to hear you're having an issue with your product. Here's our warranty policy:\n\n${matched[0]?.content || 'All products include a 1-year manufacturer warranty.'}\n\nTo help you quickly, could you please share:\n• Your order ID\n• A brief description of the issue\n• A photo if possible\n\nWarm regards,\nSupport Team`;

  } else if (/cancel|cancell/.test(text)) {
    draft = `Hi there,\n\nThank you for reaching out. Regarding cancellations:\n\n${matched[0]?.content || 'Orders can be cancelled within 2 hours of placement.'}\n\nPlease share your order ID and we'll check the current status immediately.\n\nWarm regards,\nSupport Team`;

  } else if (context) {
    draft = `Hi there,\n\nThank you for contacting us! Based on your inquiry, here's what I can share:\n\n${context}\n\nIf this doesn't fully answer your question, please reply with more details and we'll be happy to help further.\n\nWarm regards,\nSupport Team`;

  } else {
    draft = `Hi there,\n\nThank you for reaching out to us! I've received your message and am looking into it.\n\nCould you please provide a bit more detail or your order ID if applicable? This will help us give you the most accurate and speedy response.\n\nWarm regards,\nSupport Team`;
  }

  return { draft, sources: matched.map(k => k.title) };
}

// ══════════════════════════════════════════
//  PROCESS INCOMING MESSAGE (all channels)
// ══════════════════════════════════════════
function processMessage({ channel, from, fromName, subject, text }) {
  const { draft, sources } = generateDraft(text);
  const msg = {
    id:          uid('msg'),
    channel,
    from,
    fromName:    fromName || from,
    subject:     subject  || `New message via ${channel}`,
    text,
    aiDraft:     draft,
    editedDraft: draft,
    kbSources:   sources,
    status:      'pending',
    assignedTo:  null,
    createdAt:   new Date(),
    sentAt:      null,
    sentBy:      null,
  };
  messages.unshift(msg);
  console.log(`[${channel.toUpperCase()}] New message from ${from} → drafted reply (${sources.length} KB refs)`);
  return msg;
}

// ══════════════════════════════════════════
//  AUTH MIDDLEWARE
// ══════════════════════════════════════════
function auth(req, res, next) {
  const token = (req.headers['authorization'] || '').replace('Bearer ', '');
  if (!token || !sessions[token]) return res.status(401).json({ error: 'Unauthorized' });
  req.agent = sessions[token];
  next();
}

// ══════════════════════════════════════════
//  AUTH ROUTES
// ══════════════════════════════════════════
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  const agent = agents.find(a => a.email === email && a.password === password);
  if (!agent) return res.status(401).json({ error: 'Invalid email or password' });
  const token = uid('tok');
  sessions[token] = { ...agent };
  res.json({ token, agent: { id: agent.id, name: agent.name, email: agent.email, role: agent.role } });
});

app.post('/api/auth/logout', auth, (req, res) => {
  const token = (req.headers['authorization'] || '').replace('Bearer ', '');
  delete sessions[token];
  res.json({ ok: true });
});

app.get('/api/auth/me', auth, (req, res) => res.json(req.agent));

// ══════════════════════════════════════════
//  WEBHOOK ENDPOINTS
// ══════════════════════════════════════════
app.post('/webhooks/email', (req, res) => {
  const { from = 'customer@example.com', fromName, subject, text, html } = req.body;
  const body = text || (html || '').replace(/<[^>]+>/g, '').trim() || 'No content';
  const msg = processMessage({ channel: 'email', from, fromName, subject, text: body });
  res.status(200).json({ received: true, messageId: msg.id });
});

app.post('/webhooks/whatsapp', (req, res) => {
  // Supports Twilio format (From, Body) and raw format (from, text)
  const from     = req.body.From      || req.body.from     || 'whatsapp:+919876543210';
  const text     = req.body.Body      || req.body.text     || req.body.message || '';
  const fromName = req.body.ProfileName || req.body.fromName || from;
  const msg = processMessage({ channel: 'whatsapp', from, fromName, text });
  res.status(200).json({ received: true, messageId: msg.id });
});

app.post('/webhooks/sms', (req, res) => {
  const from = req.body.From || req.body.from || '+919876543210';
  const text = req.body.Body || req.body.text || '';
  const msg  = processMessage({ channel: 'sms', from, fromName: from, text });
  res.status(200).json({ received: true, messageId: msg.id });
});

// ══════════════════════════════════════════
//  QUEUE / MESSAGE ROUTES
// ══════════════════════════════════════════
app.get('/api/queue', auth, (req, res) => {
  let result = [...messages];
  if (req.query.status)  result = result.filter(m => m.status  === req.query.status);
  if (req.query.channel) result = result.filter(m => m.channel === req.query.channel);
  res.json(result);
});

app.get('/api/queue/:id', auth, (req, res) => {
  const msg = messages.find(m => m.id === req.params.id);
  if (!msg) return res.status(404).json({ error: 'Message not found' });
  res.json(msg);
});

// Update edited draft
app.patch('/api/queue/:id/draft', auth, (req, res) => {
  const msg = messages.find(m => m.id === req.params.id);
  if (!msg) return res.status(404).json({ error: 'Not found' });
  msg.editedDraft = req.body.draft;
  res.json(msg);
});

// Approve and send reply
app.post('/api/queue/:id/send', auth, (req, res) => {
  const msg = messages.find(m => m.id === req.params.id);
  if (!msg) return res.status(404).json({ error: 'Not found' });
  if (msg.status === 'sent') return res.status(400).json({ error: 'Already sent' });
  msg.status  = 'sent';
  msg.sentAt  = new Date();
  msg.sentBy  = req.agent.name;
  // In production: call Twilio/SendGrid here to dispatch msg.editedDraft
  console.log(`[SENT] ${msg.channel} reply to ${msg.from} by ${req.agent.name}`);
  res.json(msg);
});

// Mark as resolved
app.post('/api/queue/:id/resolve', auth, (req, res) => {
  const msg = messages.find(m => m.id === req.params.id);
  if (!msg) return res.status(404).json({ error: 'Not found' });
  msg.status = 'resolved';
  res.json(msg);
});

// Regenerate AI draft
app.post('/api/queue/:id/regenerate', auth, (req, res) => {
  const msg = messages.find(m => m.id === req.params.id);
  if (!msg) return res.status(404).json({ error: 'Not found' });
  const { draft, sources } = generateDraft(msg.text);
  msg.aiDraft     = draft;
  msg.editedDraft = draft;
  msg.kbSources   = sources;
  res.json(msg);
});

// Delete message
app.delete('/api/queue/:id', auth, (req, res) => {
  const idx = messages.findIndex(m => m.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  messages.splice(idx, 1);
  res.json({ ok: true });
});

// ══════════════════════════════════════════
//  KNOWLEDGE BASE ROUTES
// ══════════════════════════════════════════
app.get('/api/kb', auth, (req, res) => {
  let result = [...kbEntries];
  if (req.query.category) result = result.filter(k => k.category === req.query.category);
  if (req.query.q) {
    const q = req.query.q.toLowerCase();
    result = result.filter(k =>
      k.title.toLowerCase().includes(q) || k.content.toLowerCase().includes(q)
    );
  }
  res.json(result);
});

app.post('/api/kb', auth, (req, res) => {
  const { title, content, category = 'General' } = req.body;
  if (!title || !content) return res.status(400).json({ error: 'Title and content are required' });
  const entry = { id: uid('kb'), title, content, category, createdAt: new Date() };
  kbEntries.unshift(entry);
  res.status(201).json(entry);
});

app.put('/api/kb/:id', auth, (req, res) => {
  const entry = kbEntries.find(k => k.id === req.params.id);
  if (!entry) return res.status(404).json({ error: 'Not found' });
  const { title, content, category } = req.body;
  if (title)    entry.title    = title;
  if (content)  entry.content  = content;
  if (category) entry.category = category;
  res.json(entry);
});

app.delete('/api/kb/:id', auth, (req, res) => {
  const idx = kbEntries.findIndex(k => k.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  kbEntries.splice(idx, 1);
  res.json({ ok: true });
});

// ══════════════════════════════════════════
//  STATS ROUTE
// ══════════════════════════════════════════
app.get('/api/stats', auth, (req, res) => {
  res.json({
    total:    messages.length,
    pending:  messages.filter(m => m.status === 'pending').length,
    sent:     messages.filter(m => m.status === 'sent').length,
    resolved: messages.filter(m => m.status === 'resolved').length,
    kb:       kbEntries.length,
    byChannel: {
      email:    messages.filter(m => m.channel === 'email').length,
      whatsapp: messages.filter(m => m.channel === 'whatsapp').length,
      sms:      messages.filter(m => m.channel === 'sms').length,
    }
  });
});

// ══════════════════════════════════════════
//  SERVE FRONTEND
// ══════════════════════════════════════════
app.get('*', (_, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

// ══════════════════════════════════════════
//  START SERVER
// ══════════════════════════════════════════
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('\n╔══════════════════════════════════════╗');
  console.log('║         ReplyIQ  Server Ready        ║');
  console.log('╚══════════════════════════════════════╝');
  console.log(`\n🌐  http://localhost:${PORT}`);
  console.log('\n📋  Login credentials:');
  console.log('    Admin  → admin@replyiq.io / admin123');
  console.log('    Agent  → agent@replyiq.io / agent123');
  console.log('\n🔗  Webhook endpoints:');
  console.log(`    Email     → POST /webhooks/email`);
  console.log(`    WhatsApp  → POST /webhooks/whatsapp`);
  console.log(`    SMS       → POST /webhooks/sms\n`);
});
