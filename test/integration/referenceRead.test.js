'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { rememberApps, missingApps, wipedApps } = require('../../src/service/appLedger');
const { runScan } = require('../../src/service/scan');
const { startTestService } = require('../helpers/servers');
const { createFakeVendor } = require('../fixtures/fakeVendor');

const legacy = 'CLOAK_REF_GENERIC_' + 'a'.repeat(32);
const current = 'CREDLOOP-OPENAI_' + 'b'.repeat(32);

function scratch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reference-read-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('ledger reload preserves both reference formats and the wipe signal', t => {
  const dir = scratch(t);
  const keys = [legacy, current, current.slice(1), current + '0', current.replace('OPENAI', 'openai')]
    .map(reference => ({ reference, status: 'cloaked' }));
  rememberApps(dir, [{ id: 'both', configs: [{ keys }] }, { id: 'new', configs: [{ keys: [keys[1]] }] }]);
  assert.deepEqual(missingApps(dir, [{ id: 'new' }])[0].references, [legacy, current]);
  assert.ok(wipedApps(dir, [{ id: 'new', configs: [] }]).has('new'));
});

test('file scan reports both missing references without printing whole values', async t => {
  const dataDir = scratch(t);
  const file = path.join(dataDir, '.env');
  fs.writeFileSync(file, 'A=' + legacy + '\nB=' + current + '\n');
  const lines = [];
  await runScan({ paths: [file], dataDir, stdout: line => lines.push(line) });
  const missing = lines.filter(line => line.includes('MISSING REFERENCE'));
  assert.equal(missing.length, 2);
  for (const ref of [legacy, current]) {
    assert.ok(missing.some(line => line.includes(ref.slice(0, 20))));
    assert.ok(!lines.join('\n').includes(ref));
  }
});

test('LLM pass strips both reference formats from authentication and query before forwarding', async t => {
  const vendor = createFakeVendor({});
  await new Promise(resolve => vendor.server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => vendor.server.close(resolve)));
  const svc = await startTestService({
    autoPlantDecoys: false,
    upstreamOverrides: { openai: 'http://127.0.0.1:' + vendor.server.address().port },
  });
  t.after(() => svc.close());
  for (const [a, b] of [[legacy, current], [current, legacy]]) {
    const response = await fetch(svc.baseUrl + '/llm/openai/v1/models?key=' + a + '&alt=sse&token=' + b, {
      headers: { authorization: 'Bearer ' + a, 'x-api-key': b },
    });
    assert.equal(response.status, 200);
    const hit = vendor.hits.at(-1);
    assert.equal(hit.authorization, null);
    assert.equal(hit.xApiKey, null);
    assert.equal(hit.path, '/v1/models?alt=sse');
  }
});
