// The fingerprint of the certificate that signs the dev app, written the way Facebook wants it (docs/OWNER-TODO.md).
// Read-only. It's public: every installed copy of the app carries it. The key itself never leaves Expo.
const QUERY = `
  query SigningKey($app: String!, $id: String!) {
    app {
      byFullName(fullName: $app) {
        id
        androidAppCredentials(filter: { applicationIdentifier: $id }) {
          id
          androidAppBuildCredentialsList {
            id
            isDefault
            androidKeystore { id sha1CertificateFingerprint }
          }
        }
      }
    }
  }`;

/** Facebook's "key hash": the SHA-1 fingerprint in base64 instead of hex. */
const keyHash = (sha1) => Buffer.from(sha1.replace(/[^0-9a-f]/gi, ''), 'hex').toString('base64');

async function main() {
  const response = await fetch('https://api.expo.dev/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.EXPO_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query: QUERY,
      variables: { app: '@tamiri/weloot', id: 'com.weloot.app.dev' },
    }),
  });
  const { data, errors } = await response.json();
  if (errors) throw new Error(errors.map((error) => error.message).join('\n'));
  const all = data.app.byFullName.androidAppCredentials.flatMap(
    (credentials) => credentials.androidAppBuildCredentialsList,
  );
  for (const { isDefault, androidKeystore } of all) {
    const sha1 = androidKeystore?.sha1CertificateFingerprint;
    if (sha1) console.log(`${isDefault ? 'In use' : 'Other'}: ${keyHash(sha1)}`);
  }
  if (all.length === 0) console.log('No signing key found');
}

module.exports = { keyHash };

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
