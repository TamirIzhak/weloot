// Adds up build time: `gcloud builds list --format json | node build-minutes.js`. Prints whole minutes.
function minutes(builds) {
  const ms = builds
    .filter((build) => build.startTime)
    .map((build) => new Date(build.finishTime ?? Date.now()) - new Date(build.startTime));
  return Math.ceil(ms.reduce((sum, one) => sum + one, 0) / 60_000);
}

module.exports = { minutes };

if (require.main === module) {
  let text = '';
  process.stdin.on('data', (part) => (text += part));
  process.stdin.on('end', () => console.log(minutes(JSON.parse(text))));
}
