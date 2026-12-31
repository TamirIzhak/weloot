const assert = require('node:assert/strict');
const { test } = require('node:test');

const { keyHash } = require('./signing-key');

test('writes a fingerprint the way Facebook wants it, with or without colons', () => {
  assert.equal(keyHash('00:01:02:FF'), 'AAEC/w==');
  assert.equal(keyHash('000102ff'), 'AAEC/w==');
});
