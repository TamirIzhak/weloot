const assert = require('node:assert/strict');
const { test } = require('node:test');

const { summarize } = require('./latency');

const entry = (status, latency) => ({ httpRequest: { status, latency } });

test('counts answers and tells how long they took', () => {
  const entries = [entry(204, '0.2s'), entry(204, '0.4s'), entry(204, '6.5s'), entry(500, '1s')];
  assert.equal(
    summarize(entries),
    '3 x HTTP 204, 1 x HTTP 500; half within 1.0s, 95% within 6.5s, slowest 6.5s',
  );
});

test('says when it never ran', () => {
  assert.equal(summarize([]), 'Never ran');
});
