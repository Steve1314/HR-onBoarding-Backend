import express from 'express';
import mongoose from 'mongoose';
import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
import cors from 'cors';
import dns from 'dns';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Use Google DNS for reliable SRV record resolution (MongoDB Atlas)
dns.setServers(['8.8.8.8', '8.8.4.4']);

const app = express();
app.use(cors({
  origin: [
    'https://slategrey-emu-602047.hostingersite.com',
    'http://localhost:5173',
    'http://localhost:3000'
  ],
  methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));

const PORT = process.env.PORT || 3000;

// ─── MongoDB Connection ───────────────────────────────────────────────────────
mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 })
  .then(() => console.log('✅ MongoDB Connected'))
  .catch(err => console.error('❌ MongoDB Error:', err.message));

// ─── Schemas ──────────────────────────────────────────────────────────────────
const Submission = mongoose.model('Submission', new mongoose.Schema({
  type: String,
  traineeName: String,
  traineeEmail: String,
  startDate: String,
  endDate: String,
  status: { type: String, default: 'PENDING' },
  designation: String,
  location: String,
  signatures: mongoose.Schema.Types.Mixed,
  agreedPages: mongoose.Schema.Types.Mixed,
  allAnswers: mongoose.Schema.Types.Mixed,
  timestamp: { type: Date, default: Date.now }
}));

const Settings = mongoose.model('Settings', new mongoose.Schema({
  key: { type: String, unique: true },
  value: mongoose.Schema.Types.Mixed
}));

// ─── Email Config (DB first, .env fallback) ───────────────────────────────────
async function getEmailConfig() {
  try {
    const doc = await Settings.findOne({ key: 'emailConfig' });
    if (doc?.value?.smtpHost) {
      // No longer force-downgrading to 587 as 465 is preferred for Hostinger SSL
      return doc.value;
    }
  } catch (_) { }

  return {
    smtpHost: process.env.SMTP_HOST || 'smtp.hostinger.com',
    smtpPort: process.env.SMTP_PORT || 587,
    smtpSecure: false,
    smtpUser: process.env.SMTP_USER || '',
    smtpPass: process.env.SMTP_PASS || '',
    smtpFromName: process.env.SMTP_FROM_NAME || 'Vahlay Consulting HR',
    ccList: process.env.EMAIL_CC_LIST || ''
  };
}

// ─── SMTP Transporter ─────────────────────────────────────────────────────────
async function createTransporter() {
  const config = await getEmailConfig();
  const transporter = nodemailer.createTransport({
    host: config.smtpHost,
    port: Number(config.smtpPort) || 465,
    secure: Number(config.smtpPort) === 465,
    auth: { user: config.smtpUser, pass: config.smtpPass },
    tls: { rejectUnauthorized: false },
    connectionTimeout: 15000
  });
  return { transporter, config };
}

// ─── Email Templates (DB first, hardcoded fallback) ───────────────────────────
async function getEmailTemplates() {
  try {
    const doc = await Settings.findOne({ key: 'emailTemplates' });
    if (doc?.value) return doc.value;
  } catch (_) { }

  return {
    welcome: {
      subject: 'Welcome to Vahlay Consulting – Onboarding Initiated',
      body: 'Hello {{name}},\n\nWelcome to Vahlay Consulting! Your corporate undertaking has been successfully signed and filed.\n\nYour 8-day training phase begins on {{startDate}} and concludes on {{endDate}}. Please proceed to your assigned training bay.\n\nBest regards,\nHR & Compliance Team\nVahlay Consulting'
    },
    reminder: {
      subject: 'Action Required: Complete Your Training Assessment',
      body: 'Dear {{name}},\n\nYour mandatory 8-day training concluded on {{endDate}}. To finalise your onboarding and activate your operational access, please complete the Training Assessment via the link below.\n\nBest regards,\nHR & Compliance Team\nVahlay Consulting'
    },
    approval: {
      subject: 'Congratulations – Assessment Approved',
      body: 'Dear {{name}},\n\nYour Training Assessment & Compliance Audit has been officially reviewed and APPROVED.\n\nYou are now fully authorised to begin live operations at Vahlay Consulting.\n\nWe wish you a successful career ahead.\n\nBest regards,\nHR & Compliance Team\nVahlay Consulting'
    }
  };
}

// ─── Build Email HTML ─────────────────────────────────────────────────────────
function buildEmailHTML(name, startDate, endDate, type, assessmentLink = '', status = '', customTemplates = null) {
  const templates = customTemplates || {};
  const tpl = templates[type] || { body: '' };
  let body = tpl.body || '';

  // Replace placeholders
  body = body
    .replace(/{{name}}/g, name)
    .replace(/{{startDate}}/g, startDate)
    .replace(/{{endDate}}/g, endDate)
    .replace(/{{status}}/g, status)
    .replace(/{{link}}/g, assessmentLink);

  // If user pasted a full HTML document, use it directly (placeholders already replaced above)
  if (body.toLowerCase().includes('<!doctype') || body.toLowerCase().includes('<html')) {
    return body;
  }

  // Otherwise wrap in branded template
  const htmlBody = body.replace(/\n/g, '<br>');
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <style>
    body{font-family:Arial,sans-serif;margin:0;padding:0;background:#f4f4f4;}
    .wrap{padding:40px 20px;}
    .card{max-width:600px;margin:0 auto;background:#fff;border-radius:10px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,.08);}
    .hdr{background:#c62828;padding:30px;text-align:center;color:#fff;}
    .hdr h1{margin:0;font-size:22px;letter-spacing:1px;}
    .hdr p{margin:6px 0 0;font-size:13px;opacity:.85;}
    .body{padding:40px;color:#444;line-height:1.7;font-size:15px;}
    .cta{text-align:center;margin:30px 0;}
    .btn{background:#c62828;color:#fff!important;padding:16px 35px;text-decoration:none;border-radius:8px;font-weight:bold;display:inline-block;}
    .ftr{background:#eeeeee;padding:20px;text-align:center;color:#777;font-size:12px;}
  </style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <div class="hdr">
        <h1>VAHLAY CONSULTING</h1>
        <p>HR &amp; Compliance Division</p>
      </div>
      <div class="body">
        ${htmlBody}
        ${assessmentLink ? `<div class="cta"><a href="${assessmentLink}" class="btn">ACCESS ASSESSMENT PORTAL</a></div>` : ''}
      </div>
      <div class="ftr">© ${new Date().getFullYear()} Vahlay Consulting Group. All Rights Reserved.</div>
    </div>
  </div>
</body>
</html>`;
}

// ─── Plain-text version from template ────────────────────────────────────────
function buildPlainText(name, startDate, endDate, type, assessmentLink = '', status = '', customTemplates = null) {
  const templates = customTemplates || {};
  const tpl = templates[type] || { body: '' };
  let text = tpl.body || '';

  text = text
    .replace(/{{name}}/g, name)
    .replace(/{{startDate}}/g, startDate)
    .replace(/{{endDate}}/g, endDate)
    .replace(/{{status}}/g, status)
    .replace(/{{link}}/g, assessmentLink)
    .replace(/<[^>]*>/g, '')   // strip any HTML tags that may exist
    .trim();

  if (assessmentLink && !text.includes(assessmentLink)) {
    text += `\n\nAssessment Portal: ${assessmentLink}`;
  }

  if (!text) text = `Hello ${name}, please check your Vahlay Consulting onboarding portal.`;
  return text;
}

// ─── Core send function ───────────────────────────────────────────────────────
async function sendEmail({ to, type, name, startDate, endDate, assessmentLink = '', status = '', includeCC = true }) {
  const { transporter, config } = await createTransporter();
  const templates = await getEmailTemplates();

  const tpl = templates[type] || {};
  const subject = (tpl.subject || 'Update from Vahlay Consulting')
    .replace(/{{name}}/g, name)
    .replace(/{{startDate}}/g, startDate)
    .replace(/{{endDate}}/g, endDate);

  const html = buildEmailHTML(name, startDate, endDate, type, assessmentLink, status, templates);
  const text = buildPlainText(name, startDate, endDate, type, assessmentLink, status, templates);

  const mailOptions = {
    from: `"${config.smtpFromName}" <${config.smtpUser}>`,
    to,
    subject,
    text,
    html
  };

  if (includeCC && config.ccList) {
    mailOptions.cc = config.ccList;
  }

  const info = await transporter.sendMail(mailOptions);
  console.log(`✅ Email [${type}] → ${to} | ID: ${info.messageId}`);
  return info;
}

// ─── Daily Cron: Send 8-day reminders ────────────────────────────────────────
async function runDailyCheck() {
  const istNow = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  const todayStr = istNow.toISOString().split('T')[0];
  const list = await Submission.find({ type: 'undertaking', endDate: todayStr });

  console.log(`📅 Daily check [${todayStr}]: ${list.length} trainee(s) to remind.`);

  for (const sub of list) {
    try {
      const siteUrl = process.env.SITE_URL || 'https://slategrey-emu-602047.hostingersite.com';
      const assessmentLink = `${siteUrl}/?view=assessment&name=${encodeURIComponent(sub.traineeName)}&start=${sub.startDate}&end=${sub.endDate}`;
      await sendEmail({
        to: sub.traineeEmail,
        type: 'reminder',
        name: sub.traineeName,
        startDate: sub.startDate,
        endDate: sub.endDate,
        assessmentLink,
        includeCC: true
      });
    } catch (err) {
      console.error(`❌ Failed reminder for ${sub.traineeEmail}:`, err.message);
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
//  API ROUTES
// ═══════════════════════════════════════════════════════════════════════════════

// ─── Submissions ──────────────────────────────────────────────────────────────
app.get('/api/submissions', async (req, res) => {
  try {
    const list = await Submission.find().sort({ timestamp: -1 });
    res.json(list);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/submissions', async (req, res) => {
  try {
    const sub = new Submission(req.body);
    await sub.save();

    // Send welcome email automatically on new undertaking submission
    if (req.body.type === 'undertaking') {
      try {
        await sendEmail({
          to: req.body.traineeEmail,
          type: 'welcome',
          name: req.body.traineeName,
          startDate: req.body.startDate,
          endDate: req.body.endDate,
          includeCC: true
        });
      } catch (emailErr) {
        console.error('⚠️ Welcome email failed (record saved):', emailErr.message);
      }
    }

    res.json({ status: 'success' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.patch('/api/submissions/:id', async (req, res) => {
  try {
    await Submission.findByIdAndUpdate(req.params.id, req.body);
    res.json({ status: 'updated' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/api/submissions/:id', async (req, res) => {
  try {
    await Submission.findByIdAndDelete(req.params.id);
    res.json({ status: 'deleted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ─── Send Approval Email (called from Admin Dashboard) ───────────────────────
app.post('/api/submissions/:id/approve', async (req, res) => {
  if (req.headers['x-api-key'] !== process.env.CRON_SECRET_KEY)
    return res.status(401).json({ error: 'Unauthorized' });
  try {
    const sub = await Submission.findByIdAndUpdate(req.params.id, { status: 'APPROVED' }, { new: true });
    if (!sub) return res.status(404).json({ error: 'Submission not found' });

    // Fetch the undertaking record to get startDate
    const undertaking = await Submission.findOne({ traineeEmail: sub.traineeEmail, type: 'undertaking' });

    await sendEmail({
      to: sub.traineeEmail,
      type: 'approval',
      name: sub.traineeName,
      startDate: undertaking?.startDate || sub.startDate || '',
      endDate: sub.endDate || '',
      includeCC: true
    });

    res.json({ status: 'approved', message: 'Approval email sent.' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ─── Settings: Email Config ───────────────────────────────────────────────────
app.get('/api/settings/email', async (req, res) => {
  if (req.headers['x-api-key'] !== process.env.CRON_SECRET_KEY)
    return res.status(401).json({ error: 'Unauthorized' });
  res.json(await getEmailConfig());
});

app.post('/api/settings/email', async (req, res) => {
  if (req.headers['x-api-key'] !== process.env.CRON_SECRET_KEY)
    return res.status(401).json({ error: 'Unauthorized' });
  await Settings.findOneAndUpdate({ key: 'emailConfig' }, { value: req.body }, { upsert: true });
  res.json({ message: 'Email settings saved.' });
});

// ─── Settings: Email Templates ────────────────────────────────────────────────
app.get('/api/settings/templates', async (req, res) => {
  if (req.headers['x-api-key'] !== process.env.CRON_SECRET_KEY)
    return res.status(401).json({ error: 'Unauthorized' });
  res.json(await getEmailTemplates());
});

app.post('/api/settings/templates', async (req, res) => {
  if (req.headers['x-api-key'] !== process.env.CRON_SECRET_KEY)
    return res.status(401).json({ error: 'Unauthorized' });
  await Settings.findOneAndUpdate({ key: 'emailTemplates' }, { value: req.body }, { upsert: true });
  res.json({ message: 'Templates saved.' });
});

// ─── Settings: Dashboard Password ────────────────────────────────────────────
app.post('/api/settings/verify-pass', async (req, res) => {
  const { password } = req.body;
  const doc = await Settings.findOne({ key: 'adminConfigPassword' });
  const correct = doc ? doc.value : '8469377899';
  if (password === correct) {
    res.json({ success: true });
  } else {
    res.status(401).json({ success: false, message: 'Invalid password' });
  }
});

app.post('/api/settings/update-pass', async (req, res) => {
  if (req.headers['x-api-key'] !== process.env.CRON_SECRET_KEY)
    return res.status(401).json({ error: 'Unauthorized' });
  await Settings.findOneAndUpdate(
    { key: 'adminConfigPassword' },
    { value: req.body.newPassword },
    { upsert: true }
  );
  res.json({ message: 'Password updated.' });
});

// ─── Send Email Endpoint (used by Admin Dashboard "Send Sample") ──────────────
app.post('/api/send-email', async (req, res) => {
  if (req.headers['x-api-key'] !== process.env.CRON_SECRET_KEY)
    return res.status(401).json({ error: 'Unauthorized' });
  try {
    const { name, email, startDate, endDate, type } = req.body;
    const emailType = (type === 'onboarding') ? 'welcome' : (type || 'reminder');
    const siteUrl = process.env.SITE_URL || 'https://slategrey-emu-602047.hostingersite.com';
    const assessmentLink = emailType === 'reminder'
      ? `${siteUrl}/?view=assessment&name=${encodeURIComponent(name)}&start=${startDate}&end=${endDate}`
      : '';

    await sendEmail({
      to: email,
      type: emailType,
      name,
      startDate,
      endDate,
      assessmentLink,
      includeCC: false  // no CC on manually triggered emails
    });

    res.json({ message: `${emailType} email sent successfully to ${email}` });
  } catch (err) {
    console.error('❌ Send email error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Cron: Daily Reminder Trigger ────────────────────────────────────────────
app.get('/cron/check-and-send', async (req, res) => {
  if (req.query.key !== process.env.CRON_SECRET_KEY)
    return res.status(401).send('Unauthorized');
  try {
    await runDailyCheck();
    res.send('Daily check complete.');
  } catch (err) {
    res.status(500).send('Error: ' + err.message);
  }
});

// ─── Serve React Frontend ─────────────────────────────────────────────────────
app.use(express.static(path.join(__dirname, '../client/dist')));
app.use((req, res) => res.sendFile(path.join(__dirname, '../client/dist', 'index.html')));

// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`🚀 Vahlay Onboarding Server running on port ${PORT}`);

  // 🕒 INTERNAL CRON: Runs immediately on start, then every 24 hours
  console.log('⏰ Internal 24-hour reminder scheduler activated.');
  runDailyCheck().catch(err => console.error('❌ Startup Cron Error:', err.message));

  setInterval(() => {
    runDailyCheck().catch(err => console.error('❌ Scheduled Cron Error:', err.message));
  }, 24 * 60 * 60 * 1000); // 24 hours in milliseconds
});
