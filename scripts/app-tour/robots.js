// Finds the tour's own test accounts among the made-up phone numbers in Firebase ("Phone numbers for testing"): ones
// nobody has signed up with, or that a tour did (username Robot_…). Never a number a person uses. Sets
// ROBOT1_PHONE, ROBOT1_CODE, … for the next steps, hidden in the logs.
const { appendFileSync } = require('node:fs');

const PROJECT = 'development-1c64a';

async function google(url, body) {
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${process.env.ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
      'x-goog-user-project': PROJECT,
    },
    body: body && JSON.stringify(body),
  });
  if (response.status === 404) return {};
  if (!response.ok) throw new Error(`${new URL(url).host}: HTTP ${response.status}`);
  return response.json();
}

async function isRobot(phoneNumber) {
  const { users } = await google(
    `https://identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:lookup`,
    { phoneNumber: [phoneNumber] },
  );
  if (!users?.length) return true;
  const profile = await google(
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${users[0].localId}`,
  );
  return profile.fields?.username?.stringValue?.startsWith('Robot_') ?? false;
}

async function main() {
  const config = await google(
    `https://identitytoolkit.googleapis.com/admin/v2/projects/${PROJECT}/config`,
  );
  const numbers = Object.entries(config.signIn?.phoneNumber?.testPhoneNumbers ?? {}).sort();
  let robots = 0;
  for (const [phone, code] of numbers) {
    const local = phone.replace(/^\+972/, '0');
    for (const secret of [phone, local, code]) console.log(`::add-mask::${secret}`);
    if (!(await isRobot(phone))) continue;
    robots++;
    appendFileSync(
      process.env.GITHUB_ENV,
      `ROBOT${robots}_PHONE=${local}\nROBOT${robots}_CODE=${code}\n`,
    );
  }
  console.log(`Test numbers: ${numbers.length}, free for the tour: ${robots}`);
  if (robots === 0) throw new Error('No free test number');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
