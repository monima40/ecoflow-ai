const router = require('express').Router();
const mongoose = require('mongoose');
const { protect, authorize } = require('../middleware/auth');
const { randomUUID } = require('node:crypto');
const plans = [
  { id: 'starter', name: 'Starter', price: 2999, yearlyPrice: 28790, description: 'Single-factory monitoring, AI anomaly detection and basic reporting' },
  { id: 'professional', name: 'Professional', price: 7999, yearlyPrice: 76790, description: 'Up to five factories, AI alerts and advanced reporting' },
  { id: 'enterprise', name: 'Enterprise', price: 14999, yearlyPrice: 143990, description: 'Multi-factory management and enterprise-oriented features' }
];
const receiptSchema = new mongoose.Schema({
  billingCycle: { type: String, enum: ['monthly', 'yearly'], default: 'monthly' },
  requestId: { type: String, select: false },
  factoryId: mongoose.Schema.Types.ObjectId, purchasedBy: mongoose.Schema.Types.ObjectId,
  plan: String, amountBDT: Number, reference: String, start: Date, expiry: Date
});
// Older receipts have no request ID and remain independent historical entries.
receiptSchema.index({ factoryId: 1, purchasedBy: 1, requestId: 1 }, {
  unique: true, partialFilterExpression: { requestId: { $type: 'string' } }
});
const Receipt = mongoose.model('DemoSubscription', receiptSchema);
const sandbox = require('./sandboxPayments');
router.use('/sandbox', sandbox.router(plans));
router.use(protect);
router.get('/', async (req, res) => {
  const history = await Receipt.find({ factoryId: req.user.factoryId }).sort({ start: -1, _id: -1 }).limit(10);
  res.json({ sandbox: sandbox.enabled(), plans, history, active: Boolean(history[0] && history[0].expiry > new Date()) });
});
router.post('/', authorize('System Administrator'), async (req, res) => {
  const plan = plans.find(p => p.id === req.body?.plan);
  const { billingCycle = 'monthly', requestId } = req.body || {};
  const validKey = typeof requestId === 'string' &&
    /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(requestId);
  if (!plan || req.body.confirm !== true || !['monthly', 'yearly'].includes(billingCycle) ||
      (requestId !== undefined && !validKey) ||
      Object.keys(req.body).some(k => !['plan', 'confirm', 'billingCycle', 'requestId'].includes(k))) {
    return res.status(400).json({ message: 'Select and confirm a valid demo plan.' });
  }
  const owner = { factoryId: req.user.factoryId, purchasedBy: req.user._id };
  const start = new Date();
  const yearly = billingCycle === 'yearly';
  const expiry = previewExpiry(start, billingCycle);
  try {
    const receipt = await Receipt.create({ ...owner, requestId, billingCycle, plan: plan.id,
      amountBDT: yearly ? plan.yearlyPrice : plan.price, reference: 'DEMO-' + randomUUID(), start, expiry });
    return res.status(201).json({ simulated: true, receipt });
  } catch (error) {
    if (!requestId || error.code !== 11000) throw error;
    const receipt = await Receipt.findOne({ ...owner, requestId });
    if (!receipt || receipt.plan !== plan.id || receipt.billingCycle !== billingCycle) {
      return res.status(409).json({ message: 'Selection changed. Refresh subscription history.' });
    }
    return res.json({ simulated: true, receipt });
  }
});

// Clamp month-end and leap-day renewals to the last available UTC day.
function previewExpiry(start, cycle) {
  const end = new Date(start);
  end.setUTCMonth(start.getUTCMonth() + (cycle === 'yearly' ? 13 : 2), 0);
  end.setUTCDate(Math.min(start.getUTCDate(), end.getUTCDate()));
  return end;
}
module.exports = router;
module.exports.previewExpiry = previewExpiry;
