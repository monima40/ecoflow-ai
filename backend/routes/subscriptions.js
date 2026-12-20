const router = require('express').Router();
const mongoose = require('mongoose');
const { protect, authorize } = require('../middleware/auth');
const { randomUUID } = require('node:crypto');
const plans = [
  { id: 'starter', name: 'Starter', price: 2999, description: 'Single-factory monitoring, AI anomaly detection and basic reporting' },
  { id: 'professional', name: 'Professional', price: 7999, description: 'Up to five factories, AI alerts and advanced reporting' },
  { id: 'enterprise', name: 'Enterprise', price: 14999, description: 'Multi-factory management and enterprise-oriented features' }
];
const Receipt = mongoose.model('DemoSubscription', new mongoose.Schema({
  factoryId: mongoose.Schema.Types.ObjectId, purchasedBy: mongoose.Schema.Types.ObjectId,
  plan: String, amountBDT: Number, reference: String, start: Date, expiry: Date
}));
const sandbox = require('./sandboxPayments');
router.use('/sandbox', sandbox.router(plans));
router.use(protect);
router.get('/', async (req, res) => {
  const history = await Receipt.find({ factoryId: req.user.factoryId }).sort({ start: -1, _id: -1 }).limit(10);
  res.json({ sandbox: sandbox.enabled(), plans, history, active: Boolean(history[0] && history[0].expiry > new Date()) });
});
router.post('/', authorize('System Administrator'), async (req, res) => {
  const plan = plans.find(p => p.id === req.body?.plan);
  if (!plan || req.body.confirm !== true || Object.keys(req.body).some(k => !['plan','confirm'].includes(k))) {
    return res.status(400).json({ message: 'Select and confirm a valid demo plan.' });
  }
  const start = new Date();
  const expiry = new Date(start);
  expiry.setUTCDate(1);
  expiry.setUTCMonth(expiry.getUTCMonth() + 2, 0);
  expiry.setUTCDate(Math.min(start.getUTCDate(), expiry.getUTCDate()));
  const receipt = await Receipt.create({ factoryId: req.user.factoryId, purchasedBy: req.user._id,
    plan: plan.id, amountBDT: plan.price, reference: 'DEMO-' + randomUUID(), start, expiry });
  res.status(201).json({ simulated: true, receipt });
});
module.exports = router;
