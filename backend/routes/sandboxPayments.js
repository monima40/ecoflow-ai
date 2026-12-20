// SSLCOMMERZ sandbox only. A verified transaction is its own subscription receipt.
const express = require('express');
const mongoose = require('mongoose');
const { randomBytes } = require('node:crypto');
const { protect, authorize } = require('../middleware/auth');
const host = 'https://sandbox.sslcommerz.com';
const Payment = mongoose.model('SandboxPayment', new mongoose.Schema({
  _id: String, factory: mongoose.Schema.Types.ObjectId, buyer: mongoose.Schema.Types.ObjectId,
  plan: String, amount: Number, status: { type: String, default: 'pending' },
  paidAt: Date, expires: Date, checked: Date
}, { timestamps: true }));

function enabled() {
  const e = process.env;
  return e.PAYMENT_MODE === 'sandbox' && Boolean(e.SSLCOMMERZ_STORE_ID && e.SSLCOMMERZ_STORE_PASSWORD) &&
    [e.CLIENT_URL, e.PAYMENT_API_URL].every(s => /^https:\/\/[a-z0-9.-]+$/i.test(s));
}

async function gateway(req, path, fields, post = false) {
  const params = new URLSearchParams({
    store_id: process.env.SSLCOMMERZ_STORE_ID,
    store_passwd: process.env.SSLCOMMERZ_STORE_PASSWORD, ...fields
  });
  const transport = process.env.NODE_ENV === 'test' ? req.app.locals.gateway : fetch;
  if (!transport) throw new Error('No test gateway');
  const response = await transport(host + path + (post ? '' : '?' + params), {
    redirect: 'error', signal: AbortSignal.timeout(10000),
    ...(post ? { method: 'POST', body: params } : {})
  });
  if (!response.ok) throw new Error('Provider unavailable');
  return response.json();
}

function receiptDates(now) {
  const expires = new Date(now);
  expires.setUTCDate(1);
  expires.setUTCMonth(expires.getUTCMonth() + 2, 0);
  expires.setUTCDate(Math.min(now.getUTCDate(), expires.getUTCDate()));
  return { paidAt: now, expires };
}

async function reconcile(req, order) {
  if (order.status === 'successful') return true;
  // Query our merchant account even for failed/cancelled redirects. Ignore callback claims.
  const result = await gateway(req, '/validator/api/merchantTransIDvalidationAPI.php',
    { tran_id: order.id, format: 'json' });
  const rows = (result.element || [result]).filter(x => x.tran_id === order.id);
  const approved = x => ['VALID', 'VALIDATED'].includes(x.status);
  const candidate = rows.find(approved);
  if (!candidate) {
    const status = rows[0]?.status;
    if (rows.length !== 1 || !['FAILED', 'CANCELLED'].includes(status)) return false;
    await Payment.updateOne({ _id: order.id, status: 'pending' }, { status: status.toLowerCase() });
    return true;
  }
  if (!candidate.val_id) return false;
  const data = await gateway(req, '/validator/api/validationserverAPI.php',
    { val_id: candidate.val_id, format: 'json' });
  if (!approved(data) || data.tran_id !== order.id || data.val_id !== candidate.val_id ||
      data.currency !== 'BDT' || !/^\d+(\.0{1,2})?$/.test(String(data.amount)) ||
      Number(data.amount) !== order.amount || data.value_a !== order.plan ||
      data.value_b !== String(order.factory) || String(data.risk_level) !== '0') return false;
  // Concurrent callbacks may race. Exactly one conditional update can activate this order.
  await Payment.updateOne({ _id: order.id, status: { $ne: 'successful' } },
    { status: 'successful', ...receiptDates(new Date()) });
  return true;
}

function router(plans) {
  const r = express.Router();
  r.use((req, res, next) => enabled() ? next() : res.sendStatus(404));
  r.post('/notify/:kind', express.urlencoded({ extended: false, limit: '16kb' }), async (req, res) => {
    const kind = req.params.kind;
    const id = req.body?.tran_id;
    if (!['ipn','success','fail','cancel'].includes(kind) ||
        typeof id !== 'string' || !/^[a-f0-9]{28}$/.test(id)) return res.sendStatus(400);
    const order = await Payment.findById(id);
    if (!order) return res.sendStatus(404);
    const confirmed = await reconcile(req, order).catch(() => false);
    if (kind === 'ipn') return res.sendStatus(confirmed ? 200 : 503);
    res.redirect(303, process.env.CLIENT_URL + '/plans');
  });
  r.use(protect, authorize('System Administrator'));
  r.get('/', async (req, res) => {
    const transactions = await Payment.find({ factory: req.user.factoryId },
      'plan amount status createdAt paidAt expires').sort({ createdAt: -1 }).limit(30);
    const active = await Payment.findOne({ factory: req.user.factoryId, status: 'successful',
      expires: { $gt: new Date() } }, 'plan expires').sort({ paidAt: -1 });
    res.json({ transactions, active });
  });
  r.post('/:id/check', async (req, res) => {
    const order = await Payment.findOneAndUpdate({ _id: req.params.id, factory: req.user.factoryId,
      $or: [{ checked: null }, { checked: { $lt: new Date(Date.now() - 15000) } }] },
      { checked: new Date() });
    if (!order) return res.sendStatus(404);
    const confirmed = await reconcile(req, order).catch(() => false);
    res.sendStatus(confirmed ? 200 : 202);
  });
  r.post('/', async (req, res) => {
    const plan = plans.find(p => p.id === req.body?.plan);
    if (!plan || req.body.confirm !== true || Object.keys(req.body).length !== 2) return res.sendStatus(400);
    const order = await Payment.create({ _id: randomBytes(14).toString('hex'),
      factory: req.user.factoryId, buyer: req.user._id, plan: plan.id, amount: plan.price });
    const base = process.env.PAYMENT_API_URL + '/api/subscriptions/sandbox/notify/';
    try {
      const session = await gateway(req, '/gwprocess/v4/api.php', {
        tran_id: order.id, total_amount: plan.price, currency: 'BDT',
        value_a: plan.id, value_b: String(order.factory),
        success_url: base + 'success', fail_url: base + 'fail', cancel_url: base + 'cancel',
        ipn_url: base + 'ipn', shipping_method: 'NO', product_name: plan.name,
        product_category: 'Subscription', product_profile: 'non-physical-goods',
        cus_name: 'Sandbox Tester', cus_email: 'tester@example.com', cus_phone: '01700000000',
        cus_add1: 'Sandbox', cus_city: 'Dhaka', cus_country: 'Bangladesh', cus_postcode: '1000'
      }, true);
      if (session.status === 'FAILED') await Payment.updateOne({ _id: order.id, status: 'pending' }, { status: 'failed' });
      const url = new URL(session.GatewayPageURL);
      if (session.status !== 'SUCCESS' || url.origin !== host || url.username || url.password) throw new Error();
      res.status(201).json({ checkout: url.href });
    } catch {
      res.status(502).json({ message: 'Sandbox unavailable. Check transaction history before retrying.' });
    }
  });
  r.use((error, req, res, next) => res.sendStatus(503));
  return r;
}
module.exports = { enabled, router };
