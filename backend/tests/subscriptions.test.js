const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const mongoose = require('mongoose');
const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Factory = require('../models/Factory');
const subscriptions = require('../routes/subscriptions');
const Receipt = mongoose.model('DemoSubscription');

test('calendar expiry clamps UTC month-end and leap day', () => {
  for (const [date, cycle, expected] of [
    ['2026-01-31', 'monthly', '2026-02-28'],
    ['2024-01-31', 'monthly', '2024-02-29'],
    ['2024-02-29', 'yearly', '2025-02-28'],
    ['2026-12-21', 'yearly', '2027-12-21'],
    ['2026-12-21', 'monthly', '2027-01-21']
  ]) {
    const time = 'T18:23:45.123Z';
    assert.equal(subscriptions.previewExpiry(new Date(date + time), cycle).toISOString(), expected + time);
  }
});

test('preview billing, roles, isolation and idempotency', {
  skip: process.env.ECOFLOW_TEST_FIXTURES !== 'yes'
}, async t => {
  process.env.JWT_SECRET = randomUUID();
  process.env.PAYMENT_MODE = 'demo';
  const id = () => new mongoose.Types.ObjectId();
  const factories = [id(), id()];
  const users = [id(), id(), id(), id(), id()];
  const tag = randomUUID();
  const app = express();
  app.use(express.json());
  app.use('/api/subscriptions', subscriptions);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    server.close();
    try {
      if (mongoose.connection.readyState !== 1) return;
      for (const [model, filter] of [
        [Receipt, { factoryId: { $in: factories } }],
        [User, { _id: { $in: users }, name: tag }],
        [Factory, { _id: { $in: factories } }]
      ]) {
        for (const _id of await model.distinct('_id', filter)) await model.deleteOne({ $and: [filter, { _id }] });
        assert.equal(await model.countDocuments(filter), 0);
      }
    } finally { await mongoose.disconnect(); }
  });
  await mongoose.connect(process.env.MONGODB_URI);
  await Receipt.init();
  await Promise.all(factories.map(_id => Factory.create({ _id, name: tag + _id })));
  const roles = ['System Administrator', 'ETP Operator', 'ETP Supervisor', 'Factory Manager', 'System Administrator'];
  await Promise.all(users.map((_id, i) => User.create({ _id, name: tag, role: roles[i],
    email: tag + i + '@example.invalid', password: randomUUID(), factoryId: factories[i === 4 ? 1 : 0] })));
  const tokens = users.map(id => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '5m' }));
  async function call(i, body, status = 200) {
    const res = await fetch('http://127.0.0.1:' + server.address().port + '/api/subscriptions', {
      method: body ? 'POST' : 'GET', body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tokens[i] }
    });
    assert.equal(res.status, status);
    return res.json();
  }
  await Receipt.collection.insertOne({ factoryId: factories[0], purchasedBy: users[0],
    plan: 'starter', amountBDT: 2999, start: new Date('2025-01-01'), expiry: new Date('2025-02-01') });
  const old = await call(1);
  assert.equal(old.history[0].billingCycle, 'monthly');
  assert.equal(old.active, false);
  const body = { plan: 'starter', confirm: true };
  for (const i of [1, 2, 3]) await call(i, body, 403);
  for (const change of [{ price: 1 }, { amountBDT: 1 }, { factoryId: factories[1] },
    { billingCycle: 'weekly' }, { plan: 'unknown' }, { requestId: null }]) {
    await call(0, { ...body, ...change }, 400);
  }
  assert.equal((await call(0, body, 201)).receipt.billingCycle, 'monthly');
  for (const [plan, monthly, yearly] of [['starter', 2999, 28790],
    ['professional', 7999, 76790], ['enterprise', 14999, 143990]]) {
    for (const billingCycle of ['monthly', 'yearly']) {
      const { receipt } = await call(0, { ...body, plan, billingCycle, requestId: randomUUID() }, 201);
      assert.equal(receipt.amountBDT, billingCycle === 'monthly' ? monthly : yearly);
      assert.equal(receipt.billingCycle, billingCycle);
      assert.equal(receipt.expiry, subscriptions.previewExpiry(new Date(receipt.start), billingCycle).toISOString());
    }
  }
  const repeat = { ...body, billingCycle: 'yearly', requestId: randomUUID() };
  const submit = async () => {
    const res = await fetch('http://127.0.0.1:' + server.address().port + '/api/subscriptions', {
      method: 'POST', body: JSON.stringify(repeat),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tokens[0] }
    });
    assert([200, 201].includes(res.status));
    return (await res.json()).receipt._id;
  };
  assert.equal(new Set(await Promise.all([submit(), submit()])).size, 1);
  await call(0, { ...repeat, plan: 'enterprise' }, 409);
  const current = await call(0);
  assert.equal(current.history.length, 9);
  assert.equal(current.history[0].billingCycle, 'yearly');
  assert.equal(current.active, true);
  assert.equal((await call(4)).history.length, 0);
});
