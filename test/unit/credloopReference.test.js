'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { generateReference, parseReference, isReference } = require('../../src/cloak-core/reference');
const { classOf } = require('../../src/cloak-core/classify');
const { classifyValue, maskOf } = require('../../src/cloak-core/inventory/matching');
const { detectSecrets } = require('../../src/cloak-core/detector');

test('issue CredLoop references and read both formats without granting aliases', () => {
  for (const provider of ['OPENAI', 'GENERIC', 'ANTHROPIC']) {
    const next = generateReference(provider);
    assert.ok(next.startsWith('CREDLOOP-' + provider + '_'));
    const legacy = next.replace('CREDLOOP-', 'CLOAK_REF_');
    const view = { referenceToRecord: new Map([[legacy, { reference: legacy, id: 'old' }]]) };
    assert.deepEqual(parseReference(next), parseReference(legacy));
    assert.equal(classOf(next).provider, provider);
    assert.equal(classOf(next).class, 'ref');
    assert.deepEqual(detectSecrets('API_KEY=' + next), []);
    assert.equal(maskOf(next), next);
    assert.equal(classifyValue(next, view).status, 'stale ref');
    view.referenceToRecord.set(next, { reference: next, id: 'new' });
    assert.equal(classifyValue(next, view).credentialId, 'new');
    assert.equal(classifyValue(legacy, view).credentialId, 'old');
    for (const invalid of [next.toLowerCase(), next + '0', next.slice(1), next.slice(0, -1), next.replace(provider, ''), next.replace('-', '_')]) {
      assert.equal(isReference(invalid), false);
      assert.notEqual(maskOf(invalid), invalid);
    }
  }
});
