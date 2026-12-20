// Explicit opt-in. Only fresh random factory IDs are touched. No external delivery.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const sleep = require('node:timers/promises').setTimeout;

test('recovery and hosted sandbox contract', { skip: process.env.ECOFLOW_TEST_FIXTURES !== 'yes' }, async t => {
  const random = () => crypto.randomBytes(20).toString('hex');
  const site = 'https://ecoflow-ai.vercel.app';
  Object.assign(process.env, {
    NODE_ENV: 'test', JWT_SECRET: random(), CLIENT_URL: site, RESET_APP_URL: site,
    RESET_EMAIL_FROM: 'test@example.invalid', RESEND_API_KEY: random(),
    PAYMENT_MODE: 'demo', PAYMENT_API_URL: 'https://example.invalid',
    SSLCOMMERZ_STORE_ID: random(), SSLCOMMERZ_STORE_PASSWORD: random()
  });
  mongoose.set('autoIndex', false);
  mongoose.set('autoCreate', false);
  require('../config/db');
  const F = require('../models/Factory');
  const U = require('../models/User');
  const app = express();
  app.use(express.json());
  app.use('/api/auth', require('../routes/authRoutes'));
  app.use('/api/subscriptions', require('../routes/subscriptions'));
  const Payment = mongoose.model('SandboxPayment');
  const id = () => new mongoose.Types.ObjectId();
  const f = id(), g = id(), ids = [id(), id(), id()], tag = random();
  const email = i => tag + i + '@example.invalid';
  const old = random(), next = random(), tokens = [];
  const server = app.listen(0, '127.0.0.1');
  await require('node:events').once(server, 'listening');
  t.after(async () => {
    server.close();
    if (mongoose.connection.readyState !== 1) return;
    try {
      for (const [model, filter] of [
        [Payment, { factory: f, buyer: ids[0] }],
        [U, { _id: { $in: ids }, name: tag }],
        [F, { _id: { $in: [f,g] }, name: { $in: [tag+'0',tag+'1'] } }]
      ]) {
        const rows = await model.find(filter, '_id');
        for (const row of rows) await model.deleteOne({ $and: [filter, { _id: row._id }] });
        assert.equal(await model.countDocuments(filter), 0);
      }
    } finally { await mongoose.disconnect(); }
  });
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
  const local = 'http://127.0.0.1:' + server.address().port + '/api/';
  const client = global.fetch;
  let mailbox = [];
  // Only the Resend boundary is replaced. The real request body and link are inspected in memory.
  global.fetch = async (url, init) => {
    assert.equal(url, 'https://api.resend.com/emails');
    const mail = JSON.parse(init.body);
    const link = new URL(mail.text.split(' ').at(-1));
    mailbox.push({ url: link.origin + link.pathname, token: link.hash.slice(1), to: mail.to[0] });
    return { ok: mail.to[0] !== email(2) };
  };
  t.after(() => { global.fetch = client; });
  async function call(route, code, body, i) {
    const r = await client(local + route, { method: body ? 'POST' : 'GET', redirect: 'manual',
      headers: { 'Content-Type': 'application/json', ...(tokens[i] ? { Authorization: 'Bearer ' + tokens[i] } : {}) },
      body: JSON.stringify(body) });
    assert.equal(r.status, code, route + ' returned ' + r.status);
    return r.json().catch(() => null);
  }
  const login = (i, password, status = 200) => call('auth/login', status, { email: email(i), password });
  const password = await bcrypt.hash(old, 10);
  for (const [i, factory] of [f,g].entries()) await F.create({ _id: factory, name: tag+i });
  for (let i=0; i<3; i++) {
    await U.create({ _id: ids[i], factoryId: i === 2 ? g : f, email: email(i), password, name: tag,
      role: i === 1 ? 'Factory Manager' : 'System Administrator' });
    tokens.push((await login(i, old)).token);
  }

  await t.test('enumeration, failed delivery, throttling, expiry, rotation and session invalidation', async () => {
    const forgot = i => call('auth/forgot-password', 202, { email: email(i) });
    const reset = (token, code, value = next) => call('auth/reset-password', code, { token, password: value });
    const receive = async i => {
      const count = mailbox.length;
      const response = await forgot(i);
      for (let n=0; n<100 && mailbox.length===count; n++) await sleep(100);
      assert.equal(mailbox.length, count+1);
      const mail = mailbox.at(-1);
      assert.equal(mail.url, site + '/reset-password');
      assert(mail.to === email(i) && /^[a-f0-9]{64}$/.test(mail.token));
      assert(!JSON.stringify(response).includes(mail.token));
      return { response, token: mail.token };
    };
    const unknown = await forgot(9);
    const failed = await receive(2);
    for (let n=0; n<40 && await U.exists({ _id: ids[2], resetDigest: { $exists: true } }); n++) await sleep(100);
    await reset(failed.token, 400);
    const first = await receive(0);
    assert.deepEqual(unknown, first.response);
    await U.updateOne({ _id: ids[0] }, { resetExpires: new Date(0) });
    await reset(first.token, 400);
    await reset('0'.repeat(64), 400);
    const second = await receive(0);
    const third = await receive(0);
    await reset(second.token, 400);
    await forgot(0);
    await sleep(600);
    assert.equal(mailbox.length, 4);
    await reset(third.token, 400, 'short');
    await reset(third.token, 200);
    await reset(third.token, 400);
    await call('auth/me', 401, undefined, 0);
    await login(0, old, 401);
    tokens[0] = (await login(0, next)).token;
    await call('auth/me', 200, undefined, 0);
  });

  await t.test('sandbox permissions, merchant verification, duplicate IPN and factory-scoped receipts', async () => {
    const path = 'subscriptions/sandbox';
    const buy = { plan: 'starter', confirm: true };
    await call(path, 404, buy, 0);
    process.env.PAYMENT_MODE = 'sandbox';
    await call(path, 401, buy);
    await call(path, 403, buy, 1);
    await call(path, 400, { ...buy, amount: 1 }, 0);
    let order, status, override;
    app.locals.gateway = async (url, opts) => {
      const response = data => ({ ok: true, json: async () => data });
      const target = new URL(url);
      assert.equal(target.origin, 'https://sandbox.sslcommerz.com');
      if (opts.method === 'POST') {
        const data = Object.fromEntries(opts.body);
        assert.equal(data.total_amount, '2999');
        assert.equal(data.value_b, String(f));
        order = { tran_id: data.tran_id, amount: '2999.00', currency: 'BDT', val_id: random(),
          value_a: data.value_a, value_b: data.value_b, risk_level: 0 };
        return response({ status: 'SUCCESS', GatewayPageURL: target.origin + '/test' });
      }
      if (target.pathname.includes('merchantTransID')) return response({ element: [{ ...order, status }] });
      return response({ ...order, status, ...override });
    };
    const notify = (kind, code) => call(path+'/notify/'+kind, code, { tran_id: order.tran_id, status: 'VALID' });
    const history = (i=0) => call(path, 200, undefined, i);
    for (status of ['FAILED','CANCELLED']) {
      await call(path, 201, buy, 0);
      await notify(status === 'FAILED' ? 'fail' : 'cancel', 303);
      assert.equal((await history()).transactions[0].status, status.toLowerCase());
    }
    await call(path, 201, buy, 0);
    status = 'VALID';
    await call(path+'/'+order.tran_id+'/check', 404, {}, 2);
    for (override of [{ amount: '1' }, { currency:'USD' }, { value_a:'enterprise' },
      { value_b:String(g) }, { risk_level:1 }, { tran_id:random() }, { status:'INVALID' }]) {
      await notify('ipn', 503);
    }
    assert.equal((await history()).active, null);
    override = {};
    await Promise.all([notify('ipn', 200), notify('success', 303)]);
    const first = await history();
    assert.equal(first.active.plan, 'starter');
    await notify('ipn', 200);
    const saved = await history();
    assert.equal(saved.transactions.filter(x => x.status==='successful').length, 1);
    assert.equal(saved.active.expires, first.active.expires);
    assert.equal(saved.transactions[0].amount, 2999);
    assert.equal((await history(2)).transactions.length, 0);
  });
});
