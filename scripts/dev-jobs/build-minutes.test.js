const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { delimiter, join } = require('node:path');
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

test('run.sh counts every build, though gcloud lists 50 unless told otherwise', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gcloud-'));
  // Stands in for gcloud: 120 builds of one minute, cut at --limit as the real one does.
  writeFileSync(
    join(dir, 'gcloud'),
    `#!/usr/bin/env node
const at = process.argv.indexOf('--limit');
const build = { startTime: '2026-12-31T08:00:00Z', finishTime: '2026-12-31T08:01:00Z' };
console.log(JSON.stringify(Array(120).fill(build).slice(0, at < 0 ? 50 : Number(process.argv[at + 1]))));
`,
    { mode: 0o755 },
  );
  try {
    const out = execFileSync('bash', [join(__dirname, 'run.sh'), 'build-minutes'], {
      env: { ...process.env, PATH: dir + delimiter + process.env.PATH },
    });
    assert.equal(out.toString().trim(), '120');
  } finally {
    rmSync(dir, { recursive: true });
  }
});
