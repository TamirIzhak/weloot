// Counts problems from `gcloud logging read --format=json` on stdin. Log messages can hold user data and this output
// is public, so only the function, HTTP statuses, error type, error code and line in our bundle are shown.
const { text } = require('node:stream/consumers');

function describe(entry) {
  const payload = entry.jsonPayload ?? {};
  const parts = [entry.textPayload, payload.message, payload.stack, payload.error?.stack];
  const message = parts.filter((part) => typeof part === 'string').join('\n');
  const pick = (pattern) => message.match(pattern)?.[1];
  return [
    entry.resource?.labels?.service_name ?? 'unknown',
    entry.severity,
    entry.httpRequest?.status && `HTTP ${entry.httpRequest.status}`,
    // What an outside service (e.g. Discord) answered our function.
    Number.isInteger(payload.status) && `answered ${payload.status}`,
    pick(/\b((?:[A-Z][A-Za-z]{1,30})?Error)\b/),
    // gRPC ("7 PERMISSION_DENIED") and Firebase ("messaging/invalid-argument") codes, from fixed lists of words.
    pick(
      /\b(CANCELLED|UNKNOWN|INVALID_ARGUMENT|DEADLINE_EXCEEDED|NOT_FOUND|ALREADY_EXISTS|PERMISSION_DENIED|RESOURCE_EXHAUSTED|FAILED_PRECONDITION|ABORTED|UNIMPLEMENTED|INTERNAL|UNAVAILABLE|UNAUTHENTICATED)\b/,
    ),
    pick(/\b((?:auth|messaging|storage|firestore|functions)\/[a-z-]{3,50})\b/),
    pick(/\b(index\.js:\d+)/),
  ]
    .filter(Boolean)
    .join(' · ');
}

function summarize(entries) {
  const counts = new Map();
  for (const entry of entries) {
    const line = describe(entry);
    counts.set(line, (counts.get(line) ?? 0) + 1);
  }
  if (counts.size === 0) return 'None';
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([line, count]) => `${count} x ${line}`)
    .join('\n');
}

module.exports = { summarize };

if (require.main === module) {
  text(process.stdin).then((input) => console.log(summarize(JSON.parse(input || '[]'))));
}
