// Counts answers and times from `gcloud logging read --format=json(httpRequest…)` on stdin. Numbers only.
const { text } = require('node:stream/consumers');

function summarize(entries) {
  const statuses = new Map();
  const times = [];
  for (const { httpRequest } of entries) {
    if (!httpRequest?.status) continue;
    statuses.set(httpRequest.status, (statuses.get(httpRequest.status) ?? 0) + 1);
    const seconds = parseFloat(httpRequest.latency);
    if (Number.isFinite(seconds)) times.push(seconds);
  }
  if (statuses.size === 0) return 'Never ran';
  times.sort((a, b) => a - b);
  const at = (share) => times[Math.min(times.length - 1, Math.floor(times.length * share))];
  const answers = [...statuses].map(([status, count]) => `${count} x HTTP ${status}`).join(', ');
  return times.length === 0
    ? answers
    : `${answers}; half within ${at(0.5).toFixed(1)}s, 95% within ${at(0.95).toFixed(1)}s, slowest ${at(1).toFixed(1)}s`;
}

module.exports = { summarize };

if (require.main === module) {
  text(process.stdin).then((input) => console.log(summarize(JSON.parse(input || '[]'))));
}
