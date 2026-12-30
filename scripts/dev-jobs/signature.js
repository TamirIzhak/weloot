// Registers an Android app's signing certificate with the dev Firebase project: signature.js APK. Phone sign-in needs
// it to skip the browser check, and Google sign-in doesn't work without it. Fingerprints aren't secret (every copy of
// the app carries them). Adds only what's missing.
const { execFileSync } = require('node:child_process');
const { readdirSync } = require('node:fs');
const path = require('node:path');

const PACKAGE = 'com.weloot.app.dev';
const API = 'https://firebase.googleapis.com/v1beta1';

async function firebase(resource, body) {
  const response = await fetch(`${API}/${resource}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${process.env.ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Firebase: HTTP ${response.status}`);
  return response.json();
}

function fingerprints(apk) {
  const tools = path.join(process.env.ANDROID_HOME, 'build-tools');
  const newest = readdirSync(tools)
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    .at(-1);
  const output = execFileSync(path.join(tools, newest, 'apksigner'), [
    'verify',
    '--print-certs',
    apk,
  ]);
  const find = (kind) =>
    output.toString().match(new RegExp(`certificate ${kind} digest: (\\w+)`))?.[1];
  return [
    { certType: 'SHA_1', shaHash: find('SHA-1') },
    { certType: 'SHA_256', shaHash: find('SHA-256') },
  ];
}

async function main(apk) {
  const { apps = [] } = await firebase('projects/development-1c64a/androidApps');
  const app = apps.find((a) => a.packageName === PACKAGE);
  if (!app) throw new Error(`${PACKAGE} isn't in the Firebase project`);
  const { certificates = [] } = await firebase(`${app.name}/sha`);
  for (const certificate of fingerprints(apk)) {
    if (!certificate.shaHash) throw new Error(`No ${certificate.certType} in the APK`);
    const known = certificates.some((c) => c.shaHash.toLowerCase() === certificate.shaHash);
    if (!known) await firebase(`${app.name}/sha`, certificate);
    console.log(`${certificate.certType}: ${known ? 'already registered' : 'registered now'}`);
  }
}

main(process.argv[2]).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
