// Downloads the latest finished Android build from Expo: download.js FILE. Prints no links (public logs).
const { createWriteStream } = require('node:fs');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const QUERY = `
  query LatestBuild($app: String!) {
    app {
      byFullName(fullName: $app) {
        id
        builds(offset: 0, limit: 1, filter: { platform: ANDROID, status: FINISHED, buildProfile: "cloud" }) {
          id
          completedAt
          artifacts { applicationArchiveUrl }
        }
      }
    }
  }`;

async function main(file) {
  const response = await fetch('https://api.expo.dev/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.EXPO_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query: QUERY, variables: { app: '@tamiri/weloot' } }),
  });
  const { data, errors } = await response.json();
  if (errors) throw new Error(`Expo refused the request (${errors.length} errors)`);
  const build = data.app.byFullName.builds[0];
  if (!build) throw new Error('No finished build');
  console.log(`Build ${build.id}, finished ${build.completedAt}`);
  const apk = await fetch(build.artifacts.applicationArchiveUrl);
  if (!apk.ok) throw new Error(`Download failed: HTTP ${apk.status}`);
  await pipeline(Readable.fromWeb(apk.body), createWriteStream(file));
}

main(process.argv[2]).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
