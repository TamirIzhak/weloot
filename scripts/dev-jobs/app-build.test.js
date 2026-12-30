const assert = require('node:assert/strict');
const { test } = require('node:test');

const { failedSteps, redact } = require('./app-build');

test('finds the failed step and keeps its lines', () => {
  const logs = [
    { phase: 'PREBUILD', msg: 'fine' },
    { phase: 'PREBUILD', marker: 'end-phase', result: 'success' },
    { phase: 'RUN_GRADLEW', msg: '* What went wrong:\nno file' },
    { phase: 'RUN_GRADLEW', marker: 'end-phase', result: 'failed' },
  ];
  assert.deepEqual(failedSteps(['not json', ...logs.map((l) => JSON.stringify(l))].join('\n')), [
    { name: 'RUN_GRADLEW', lines: ['* What went wrong:', 'no file'], failed: true },
  ]);
});

test('removes keys, tokens, addresses and link parameters', () => {
  const key = `AIza${'x'.repeat(35)}`;
  const output = redact(
    `${key} token=abcdefghijklmnop dana@example.com https://a.b/c?sig=s3cret ${'k'.repeat(45)} Task :app:build`,
  );
  assert.equal(output, '[key] token=[removed] [email] https://a.b/c [removed] Task :app:build');
});
