const mongoose = require('mongoose');
const AI = require('../models/AIAnalysis');
const Workflow = require('../models/AlertWorkflow');
const { protect, authorize } = require('../middleware/auth');

// Reserve the two explicit historical test signatures. Scores, dates and
// simulated input sources are never evidence of a mock prediction.
const operational = factoryId => ({
  factoryId,
  explanation: { $not: /^(?:Temporary mock prediction\. ML model integration|Mock anomaly for backend test\.$)/i }
});

const eligible = factoryId => ({
  ...operational(factoryId),
  $or: [{ isAnomaly: true }, { severity: { $in: ['Warning', 'Critical'] } }]
});

async function attach(records, factoryId) {
  const rows = await Workflow.find({ factoryId, analysisId: { $in: records.map(x => x._id) } })
    .select('analysisId status acknowledgedAt resolvedAt').lean();
  const byId = new Map(rows.map(x => [String(x.analysisId), x]));
  return records.map(x => ({ ...x, workflow: byId.get(String(x._id)) || { status: 'Open' } }));
}

async function summary(factoryId) {
  const [result] = await AI.aggregate([
    { $match: eligible(factoryId) },
    { $project: { severity: 1, createdAt: 1 } },
    { $lookup: {
      from: Workflow.collection.name, localField: '_id', foreignField: 'analysisId',
      pipeline: [{ $match: { factoryId } }, { $project: { status: 1 } }], as: 'workflow'
    } },
    { $set: { state: { $ifNull: [{ $first: '$workflow.status' }, 'Open'] } } },
    { $facet: {
      counts: [{ $group: {
        _id: '$state', count: { $sum: 1 },
        critical: { $sum: { $cond: [{ $eq: ['$severity', 'Critical'] }, 1, 0] } }
      } }],
      recent: [{ $match: { state: { $ne: 'Resolved' } } },
        { $sort: { createdAt: -1, _id: -1 } }, { $limit: 5 }]
    } }
  ]);
  const totals = { Open: 0, Acknowledged: 0, Resolved: 0, criticalUnresolved: 0 };
  for (const row of result.counts) {
    totals[row._id] = row.count;
    if (row._id !== 'Resolved') totals.criticalUnresolved += row.critical;
  }
  const ids = result.recent.map(x => x._id);
  const recent = await AI.find({ factoryId, _id: { $in: ids } })
    .sort({ createdAt: -1, _id: -1 }).populate('readingId').lean();
  return { totals, outstanding: await attach(recent, factoryId) };
}

function register(router, viewers, investigators) {
  const path = '/alerts/:id';
  async function load(req, res, next) {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.sendStatus(400);
    const filter = { ...eligible(req.user.factoryId), _id: req.params.id };
    req.incident = await AI.findOne(filter).populate('readingId').lean();
    if (!req.incident) return res.sendStatus(404);
    next();
  }
  async function detail(req, res) {
    const workflow = await Workflow.findOne({
      factoryId: req.user.factoryId, analysisId: req.incident._id
    }).select('-events.requestId').lean();
    res.json({ alert: { ...req.incident, workflow: workflow || { status: 'Open', notes: [], events: [] } } });
  }
  router.get(path, protect, authorize(...viewers), load, detail);
  for (const action of ['acknowledge', 'resolve', 'notes']) {
    const note = action === 'notes';
    const resolve = action === 'resolve';
    const roles = resolve ? ['ETP Supervisor', 'System Administrator'] : investigators;
    router[note ? 'post' : 'patch'](path + '/' + action, protect, authorize(...roles), load,
      async (req, res) => {
        const { factoryId, _id: by, name } = req.user;
        const analysisId = req.incident._id;
        const key = { factoryId, analysisId };
        const at = new Date();
        const event = { action, by, at };
        const filter = { ...key };
        const update = { $push: { events: event } };
        if (note) {
          const { text, requestId } = req.body || {};
          if (typeof text !== 'string' || !text.trim() || text.length > 1500 ||
              typeof requestId !== 'string' || !/^[a-f0-9-]{32,36}$/i.test(requestId)) {
            return res.status(400).json({ message: 'Provide a note and a unique request ID.' });
          }
          event.requestId = requestId;
          filter['events.requestId'] = { $ne: requestId };
          filter.status = { $ne: 'Resolved' };
          filter['notes.199'] = { $exists: false };
          update.$push.notes = { by, name, at, text: text.trim() };
          update.$setOnInsert = { status: 'Open' };
        } else {
          filter.status = resolve ? 'Acknowledged' : 'Open';
          update.$set = resolve ? { status: 'Resolved', resolvedBy: by, resolvedAt: at }
            : { status: 'Acknowledged', acknowledgedBy: by, acknowledgedAt: at };
        }
        // Use the analysis ID as the workflow primary key even during index startup.
        // A losing first writer can only update if the transition is still legal.
        filter._id = analysisId;
        let result;
        try {
          result = await Workflow.updateOne(filter, update, { upsert: !resolve, runValidators: true });
        } catch (err) {
          if (err.code !== 11000) throw err;
          result = await Workflow.updateOne(filter, update, { runValidators: true });
        }
        if (!result.modifiedCount && !result.upsertedCount) {
          return res.status(409).json({ message: 'Action unavailable or already recorded. Refresh before continuing.' });
        }
        return detail(req, res);
      });
  }
  router.use('/alerts/:id', (err, req, res, next) => {
    res.status(500).json({ message: 'Investigation unavailable. Check history before retrying.' });
  });
}
module.exports = { operational, eligible, attach, summary, register };
