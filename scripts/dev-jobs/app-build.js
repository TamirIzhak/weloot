// The last Android build on Expo: status, error and the end of the failed step. Read-only. This output is public,
// so keys, tokens, email addresses and link parameters are removed.
const TAIL_LINES = 90;
const QUERY = `
  query LastBuild($app: String!) {
    app {
      byFullName(fullName: $app) {
        id
        builds(offset: 0, limit: 1, filter: { platform: ANDROID }) {
          id
          status
          buildProfile
          createdAt
          completedAt
          logFileUrls
          error { errorCode message }
        }
      }
    }
  }`;

function redact(text) {
  return text
    .replace(/(https?:\/\/[^\s?"']+)\?[^\s"']*/g, '$1')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
    .replace(/AIza[\w-]{20,}/g, '[key]')
    .replace(
      /\b(bearer|token|password|secret|api_?key)(["']?\s*[:=]?\s*["']?)[\w./+-]{12,}/gi,
      '$1$2[removed]',
    )
    .replace(/\b[A-Za-z0-9_-]{40,}\b/g, '[removed]');
}

/** The steps that failed, each with its last lines. Logs are one JSON object per line. */
function failedSteps(logs) {
  const steps = new Map();
  for (const line of logs.split('\n')) {
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    const name = entry.buildStepDisplayName ?? entry.buildStepId ?? entry.phase;
    if (!name) continue;
    const step = steps.get(name) ?? { name, lines: [], failed: false };
    if (typeof entry.msg === 'string') step.lines.push(...entry.msg.split('\n'));
    if (typeof entry.err?.message === 'string') step.lines.push(entry.err.message);
    if (['fail', 'failed'].includes(entry.result)) step.failed = true;
    steps.set(name, step);
  }
  return [...steps.values()].filter((step) => step.failed);
}

async function main() {
  const response = await fetch('https://api.expo.dev/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.EXPO_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query: QUERY, variables: { app: '@tamiri/weloot' } }),
  });
  const { data, errors } = await response.json();
  if (errors) throw new Error(redact(errors.map((error) => error.message).join('\n')));
  const build = data.app.byFullName.builds[0];
  if (!build) return console.log('No Android builds yet');
  console.log(`Build ${build.id} (${build.buildProfile}): ${build.status}`);
  console.log(`Started ${build.createdAt}, ended ${build.completedAt ?? '-'}`);
  if (build.error) console.log(redact(`Error: ${build.error.errorCode}: ${build.error.message}`));
  if (build.status !== 'ERRORED') return;
  const parts = await Promise.all(
    build.logFileUrls.map(async (url) => {
      const log = await fetch(url);
      return log.ok ? log.text() : '';
    }),
  );
  const steps = failedSteps(parts.join('\n'));
  if (steps.length === 0) console.log('No failed step found in the logs');
  for (const step of steps) {
    console.log(`\n== ${step.name}`);
    const wrong = step.lines.findIndex((line) =>
      /What went wrong|FAILURE:|^e: |error:/i.test(line),
    );
    if (wrong >= 0 && wrong < step.lines.length - TAIL_LINES) {
      console.log(redact(step.lines.slice(wrong, wrong + 25).join('\n')), '\n...');
    }
    console.log(redact(step.lines.slice(-TAIL_LINES).join('\n')));
  }
}

module.exports = { failedSteps, redact };

if (require.main === module) {
  main().catch((error) => {
    console.error(redact(String(error)));
    process.exitCode = 1;
  });
}
