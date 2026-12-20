const router = require('express').Router();
const { randomBytes, createHash } = require('node:crypto');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const digest = value => createHash('sha256').update(value).digest('hex');
const windows = new Map();
function allowed(key, max) {
  const now = Date.now();
  if (windows.size >= 5000) {
    for (const [id, entry] of windows) if (entry.until <= now) windows.delete(id);
    if (windows.size >= 5000 && !windows.has(key)) return false;
  }
  let entry = windows.get(key);
  if (!entry || entry.until <= now) {
    entry = { until: now + 15 * 60 * 1000, count: 0 };
    windows.set(key, entry);
  }
  return ++entry.count <= max;
}

async function deliver(email, transport) {
  const { RESET_APP_URL, RESET_EMAIL_FROM, RESEND_API_KEY } = process.env;
  if (!transport && (!RESET_EMAIL_FROM || !RESEND_API_KEY || !RESET_APP_URL?.startsWith('https://'))) return;
  const token = randomBytes(32).toString('hex');
  const result = await User.updateOne({ email, isActive: true }, {
    resetDigest: digest(token), resetExpires: new Date(Date.now() + 15 * 60 * 1000)
  });
  if (!result.matchedCount) return;
  try {
    await sendLink(email, token, transport);
  } catch (error) {
    // A failed delivery must not revoke a newer link.
    await User.updateOne({ email, resetDigest: digest(token) }, {
      $unset: { resetDigest: 1, resetExpires: 1 }
    });
    throw error;
  }
}

async function sendLink(email, token, transport) {
  if (transport) return transport(email, token);
  const { RESET_APP_URL, RESET_EMAIL_FROM, RESEND_API_KEY } = process.env;
  const link = new URL('/reset-password', RESET_APP_URL);
  if (link.username || link.password || link.origin !== new URL(process.env.CLIENT_URL).origin) {
    throw new Error('Invalid reset origin');
  }
  link.hash = token;
  const reply = await fetch('https://api.resend.com/emails', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: { Authorization: 'Bearer ' + RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: RESET_EMAIL_FROM, to: [email], subject: 'EcoFlow password reset',
      text: 'Use this link within 15 minutes to reset your password. Ignore it if you did not request it. ' + link.href })
  });
  if (!reply.ok) throw new Error('Delivery unavailable');
}

router.post('/forgot-password', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  res.status(202).json({ message: 'If the account is eligible, check your email for a reset link.' });
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !allowed('send:' + req.ip, 12) || !allowed(digest(email), 3)) return;
  const transport = process.env.NODE_ENV === 'test' && req.app.locals.testMailer;
  deliver(email, transport).catch(() => console.error('Password reset delivery failed.'));
});

router.post('/reset-password', async (req, res) => {
  const { token, password } = req.body || {};
  if (!allowed('reset:' + req.ip, 20)) return res.status(429).json({ message: 'Try later.' });
  if (typeof password !== 'string' || password.trim().length < 12 || Buffer.byteLength(password) > 72)
    return res.status(400).json({ message: 'Choose at least 12 characters, up to 72 bytes.' });
  const invalid = () => res.status(400).json({ message: 'Invalid or expired reset link.' });
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return invalid();
  const filter = () => ({ resetDigest: digest(token), resetExpires: { $gt: new Date() }, isActive: true });
  if (!await User.exists(filter())) return invalid();
  const hash = await bcrypt.hash(password, 12);
  const result = await User.updateOne(filter(), {
    $set: { password: hash }, $inc: { sessionVersion: 1 },
    $unset: { resetDigest: 1, resetExpires: 1 }
  });
  if (!result.modifiedCount) return invalid();
  res.json({ message: 'Password updated. Sign in again.' });
});
module.exports = router;
