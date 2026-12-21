const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const express = require('express');
const registerDocs = require('../docs');

test('public reference serves local assets and a read-only OpenAPI document', async t => {
  const app = express();
  registerDocs(app);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/api-docs';
  const page = await fetch(url);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /EcoFlow AI API Documentation/);
  const config = await (await fetch(url + '/init.js')).text();
  assert.match(config, /supportedSubmitMethods: \[\]/);
  assert.match(config, /validatorUrl: null/);
  for (const file of ['swagger-ui.css', 'swagger-ui-bundle.js']) {
    const asset = await fetch(url + '/' + file);
    assert.equal(asset.status, 200);
    await asset.body.cancel();
  }
  const spec = await (await fetch(url + '.json')).json();
  assert.equal(spec.openapi, '3.0.3');
  assert.equal(spec.components.securitySchemes.bearerAuth.scheme, 'bearer');
  const anonymous = new Set(['/', '/api/auth/login', '/api/auth/forgot-password',
    '/api/auth/reset-password', '/api/subscriptions/sandbox/notify/{kind}']);
  for (const [path, methods] of Object.entries(spec.paths)) {
    for (const operation of Object.values(methods)) {
      assert.deepEqual(operation.security, anonymous.has(path) ? [] : [{ bearerAuth: [] }], path);
      assert.ok(operation.summary && operation.responses);
    }
  }
});
