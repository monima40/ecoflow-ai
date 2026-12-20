const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const F = require('../models/Factory');
const U = require('../models/User');
const R = require('../models/WaterReading');
const A = require('../models/AIAnalysis');
const W = require('../models/AlertWorkflow');

test('stage monitoring and investigations', { skip: process.env.ECOFLOW_TEST_FIXTURES !== 'yes' }, async t => {
  require('../config/db');
  const id = () => new mongoose.Types.ObjectId();
  const f = id(), other = id(), prefix = randomUUID();
  const factoryIds = [f, other];
  const users = [id(), id(), id(), id(), id()];
  const app = express();
  app.use(express.json());
  app.use('/api/ai', require('../routes/aiRoutes'));
  app.use('/api/readings', require('../routes/waterReadingRoutes'));
  process.env.JWT_SECRET = randomUUID();
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    server.close();
    try {
      if (mongoose.connection.readyState !== 1) return;
      for (const [Model, filter] of [
        [W, { factoryId: f }], [A, { factoryId: f }], [R, { factoryId: f }],
        [U, { _id: { $in: users }, name: prefix }], [F, { _id: { $in: factoryIds } }]
      ]) {
        const rows = await Model.find(filter, '_id');
        for (const row of rows) await Model.deleteOne({ ...filter, _id: row._id });
        assert.equal(await Model.countDocuments(filter), 0);
      }
    } finally { await mongoose.disconnect(); }
  });
  await mongoose.connect(process.env.MONGODB_URI);
  await W.init();
  await Promise.all(factoryIds.map(_id => F.create({ _id, name: prefix + _id })));
  await Promise.all(['ETP Operator', 'ETP Supervisor', 'Factory Manager', 'System Administrator',
    'System Administrator'].map((role, i) => U.create({
    _id: users[i], factoryId: i === 4 ? other : f, role, name: prefix,
    email: prefix + i + '@example.invalid', password: randomUUID()
  })));
  const tokens = users.map(uid => jwt.sign({ id: uid }, process.env.JWT_SECRET, { expiresIn: '5m' }));
  async function req(i, route, method = 'GET', body, status = 200) {
    const r = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + route, {
      method, headers: { 'Content-Type': 'application/json',
        ...(tokens[i] ? { Authorization: 'Bearer ' + tokens[i] } : {}) },
      body: body && JSON.stringify(body)
    });
    if (!status) return r.status;
    assert.equal(r.status, status, route + ' returned ' + r.status);
    return r.json().catch(() => null);
  }
  const values = { ph: 3, temperature: 28, turbidity: 10 };
  await t.test('legacy, invalid, missing and independent latest stages', async () => {
    await req(0, 'readings', 'POST', { ...values, stage: 'bogus' }, 400);
    const legacy = await R.collection.insertOne({ ...values, factoryId: f, recordedBy: users[0], recordedAt: new Date() });
    const body = { ...values, stage: 'inlet', source: 'simulated' };
    const saved = await req(0, 'readings', 'POST', body, 201);
    await req(0, 'readings', 'POST', { ...body, recordedAt: '2020-01-01' }, 201);
    const path = 'readings/latest-by-stage';
    await req(-1, path, 'GET', null, 401);
    const { stages } = await req(2, path);
    assert.equal(stages.inlet._id, saved.reading._id);
    assert.equal(stages.inlet.source, 'simulated');
    assert.equal(stages.unspecified._id, String(legacy.insertedId));
    assert.equal(stages.unspecified.stage, 'unspecified');
    assert.equal(stages.outlet, null);
    assert(Object.values((await req(4, path)).stages).every(x => x === null));
  });
  const info = { ...values, analyzedBy: users[0], factoryId: f, isAnomaly: false,
    severity: 'Critical', anomalyScore: 0.0814, explanation: 'Test-owned incident' };
  const alert = await A.create(info);
  const normal = await A.create({ ...info, severity: 'Normal', ph: 7 });
  await t.test('explicit historical mocks stay stored but outside operations', async () => {
    const mock = await A.create({ ...info, isAnomaly: true, anomalyScore: 0.92,
      explanation: 'Mock anomaly for backend test.' });
    await A.create({ ...info, anomalyScore: 0,
      explanation: 'Temporary mock prediction. ML model integration pending.' });
    const zero = await A.create({ ...info, severity: 'Normal', anomalyScore: 0 });
    const history = await req(0, 'ai/history');
    assert.equal(history.total, 3);
    assert(history.analyses.some(x => x._id === zero.id));
    const alerts = await req(0, 'ai/alerts');
    assert.equal(alerts.total, 1);
    assert.equal(alerts.totals.Open, 1);
    assert.deepEqual(alerts.outstanding.map(x => x._id), [alert.id]);
    await req(0, 'ai/alerts/' + mock.id, 'GET', null, 404);
    await req(0, 'ai/alerts/' + mock.id + '/acknowledge', 'PATCH', {}, 404);
    assert.equal(await A.countDocuments({ factoryId: f }), 5);
  });
  const list = 'ai/alerts', path = list + '/' + alert.id;
  await t.test('virtual Open, eligibility, authorization and cross-factory rejection', async () => {
    await req(-1, path, 'GET', null, 401);
    await req(4, path, 'GET', null, 404);
    await req(4, path+'/acknowledge', 'PATCH', {}, 404);
    await req(0, list+'/'+normal.id, 'GET', null, 404);
    const result = await req(2, list);
    assert.equal(result.alerts[0].workflow.status, 'Open');
    assert.equal(result.totals.criticalUnresolved, 1);
    assert.equal(await W.countDocuments({ factoryId: f }), 0);
    await req(2, path+'/acknowledge', 'PATCH', {}, 403);
    await req(2, path+'/notes', 'POST', {}, 403);
    await req(0, path+'/resolve', 'PATCH', {}, 403);
    await req(1, path+'/resolve', 'PATCH', {}, 409);
  });
  await t.test('concurrent acknowledgements, idempotent notes and immutable predictions', async () => {
    const parallel = async fn => assert.deepEqual((await Promise.all([fn(), fn()])).sort(), [200,409]);
    await parallel(() => req(0, path+'/acknowledge', 'PATCH', {}, null));
    const note = { text: 'Check sample', requestId: randomUUID(), by: users[4], factoryId: other };
    await parallel(() => req(1, path+'/notes', 'POST', note, null));
    await req(0, path+'/notes', 'POST', { ...note, requestId: randomUUID() });
    await req(3, path+'/notes', 'POST', { ...note, requestId: randomUUID() });
    const record = (await req(2, path)).alert.workflow;
    assert.equal(record.notes.length, 3);
    assert.equal(record.notes[0].by, String(users[1]));
    assert.equal(record.acknowledgedBy, String(users[0]));
    assert.equal((await req(1, list)).totals.Acknowledged, 1);
    await parallel(() => req(3, path+'/resolve', 'PATCH', {}, null));
    await req(1, path+'/notes', 'POST', { ...note, requestId: randomUUID() }, 409);
    const done = await req(0, list);
    assert.equal(done.totals.Resolved, 1);
    assert.equal(done.totals.criticalUnresolved, 0);
    assert.equal(done.outstanding.length, 0);
    assert.equal((await req(2, path)).alert.workflow.events.length, 5);
    assert.equal((await A.findById(alert.id)).updatedAt.getTime(), alert.updatedAt.getTime());
  });
  await t.test('older unresolved incidents remain in all-time counts outside first page', async () => {
    const older = await A.create(info);
    await req(0, list+'/'+older.id+'/notes', 'POST', { text: 'First note', requestId: randomUUID() });
    await req(1, list+'/'+older.id+'/acknowledge', 'PATCH', {});
    await A.create({ ...info, severity: 'Normal', isAnomaly: true });
    const page = await req(1, list+'?limit=1');
    assert.equal(page.alerts.length, 1);
    assert.equal(page.total, 3);
    assert.equal(page.totals.criticalUnresolved, 1);
    assert.equal(page.outstanding.length, 2);
    await req(1, list+'/'+older.id+'/resolve', 'PATCH', {});
  });
});
