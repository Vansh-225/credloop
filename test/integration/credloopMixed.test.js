'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { startTestService } = require('../helpers/servers');
const { createFakeVendor } = require('../fixtures/fakeVendor');
const { storeDetectedSecret } = require('../../src/cloak-core/vault');

test('mixed references share a key but never share revocation or implicit aliases', async t => {
  const vendor = createFakeVendor({});
  await new Promise(resolve => vendor.server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => vendor.server.close(resolve)));
  const svc = await startTestService({ autoPlantDecoys: false,
    upstreamOverrides: { openai: 'http://127.0.0.1:' + vendor.server.address().port } });
  t.after(() => svc.close());
  const { registry, store } = svc.ctx;
  const value = 'fixture-' + require('node:crypto').randomUUID();
  const { id, reference } = storeDetectedSecret({ registry, store, value, provider: 'openai' });
  assert.match(reference, /^CREDLOOP-OPENAI_[a-f0-9]{32}$/);
  const legacy = reference.replace('CREDLOOP-', 'CLOAK_REF_');
  const call = async token => {
    const response = await fetch(svc.baseUrl + '/proxy/v1/chat/completions', {
      method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'test', messages: [] }),
    });
    await response.text();
    return response.status;
  };
  assert.throws(() => storeDetectedSecret({ registry, store, value: reference, provider: 'openai' }), /ref-shaped/);
  assert.equal(await call(legacy), 401);
  assert.throws(() => storeDetectedSecret({ registry, store, value: legacy, provider: 'openai' }), /ref-shaped/);
  const oldId = 'binding_' + 'a'.repeat(32);
  const newId = 'binding_' + 'b'.repeat(32);
  const existing = registry.ensureBinding(id, oldId, { reference: legacy });
  assert.equal(registry.ensureBinding(id, oldId), legacy);
  const next = registry.ensureBinding(id, newId);
  assert.match(next, /^CREDLOOP-OPENAI_[a-f0-9]{32}$/);
  assert.notEqual(next, reference);
  assert.equal(await call(next.replace('CREDLOOP-', 'CLOAK_REF_')), 401);
  assert.throws(() => registry.ensureBinding(id, oldId, { reference: next }), /binding-changed/);
  assert.equal(await call(existing), 200);
  assert.equal(await call(next), 200);
  assert.equal(registry.revokeBinding(id, newId, next), true);
  assert.equal(await call(next), 401);
  assert.equal(await call(existing), 200);
  assert.equal(vendor.hits.length, 3);
  assert.ok(vendor.hits.every(hit => hit.authorization === 'Bearer ' + value));
});
