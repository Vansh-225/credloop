'use strict';

// opaque refs: CLOAK_REF_<PROVIDER>_<32 hex>, 128 bits of CSPRNG, derives nothing from the secret.
// token form is safe in .env files, shells and config parsers; the provider tag is cosmetic.

const crypto = require('node:crypto');

const REF_PREFIX = 'CLOAK_REF_';

const REF_PATTERN = /^(?:CLOAK_REF_|CREDLOOP-)([A-Z0-9]{1,24})_([0-9a-f]{32})$/;

const REF_IN_TEXT_SOURCE = REF_PATTERN.source.slice(1, -1);
const hasReferencePrefix = value => typeof value === 'string' && /^(?:CLOAK_REF_|CREDLOOP-)/.test(value);

function providerTag(provider) {
  const tag = String(provider || 'generic').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return tag.length > 0 && tag.length <= 24 ? tag : 'GENERIC';
}

function generateReference(provider) {
  return `${REF_PREFIX}${providerTag(provider)}_${crypto.randomBytes(16).toString('hex')}`;
}

function parseReference(ref) {
  if (typeof ref !== 'string') return null;
  const m = REF_PATTERN.exec(ref);
  if (!m) return null;
  return { provider: m[1], random: m[2] };
}

function isReference(s) {
  return parseReference(s) !== null;
}

module.exports = { generateReference, parseReference, isReference, REF_PATTERN, REF_IN_TEXT_SOURCE, hasReferencePrefix };
