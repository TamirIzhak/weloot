const assert = require('node:assert/strict');
const { test } = require('node:test');

const { minutes } = require('./build-minutes');

test('adds up build time in whole minutes, without builds that never started', () => {
  const builds = [
    { startTime: '2026-12-31T08:00:00.123456789Z', finishTime: '2026-12-31T08:01:30.123456789Z' },
    { startTime: '2026-12-31T08:00:00Z', finishTime: '2026-12-31T08:01:00Z' },
    { status: 'QUEUED' },
  ];
  assert.equal(minutes(builds), 3);
  assert.equal(minutes([]), 0);
});
