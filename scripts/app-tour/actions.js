// Steps the signed-in tours share.
const {
  adb,
  find,
  hideKeyboard,
  isOpen,
  key,
  launch,
  press,
  resume,
  screens,
  sleep,
  step,
  tap,
  type,
} = require('./phone');

/** Starts the app with the newest update, browsing from Tel Aviv. */
async function start() {
  adb('shell', 'pm', 'clear', 'com.weloot.app.dev');
  // Sign-in may open a browser check: a new phone's Chrome would stop at its welcome screen.
  adb('shell', 'echo "chrome --disable-fre --no-first-run" > /data/local/tmp/chrome-command-line');
  adb('shell', 'am', 'set-debug-app', '--persistent', 'com.android.chrome');
  await step('start', launch);
  await sleep(30_000); // Downloads the newest update.
  await step('after update', async () => {
    await launch();
    await tap('location-chip');
    await tap(/^browse-city.*-input$/);
    adb('shell', 'input', 'text', 'Tel%sAviv');
    await tap(/^browse-city.*-5000$/);
    await find('tab-bar');
  });
}

async function signIn(robot) {
  await step('sign-in sheet', async () => {
    await tap('tab-add');
    await find('methods-step');
  });
  const signedIn = await step(
    'phone and code',
    async () => {
      const sendCode = async () => {
        await press('sign-in-phone');
        await type('phone-input', process.env[`ROBOT${robot}_PHONE`]);
        key(66); // Enter sends the code.
      };
      await sendCode();
      // A browser check may come first. If the phone doesn't come back to the app by itself, say so and go on.
      if (!(await isOpen('code-input', 60))) {
        console.log(`Not back from the browser check. Open: ${screens()}`);
        resume();
        if (!(await isOpen('code-input', 20))) {
          await launch();
          await tap('tab-add');
          await sendCode();
          await find('code-input', 60);
        }
      }
      await type('code-input', process.env[`ROBOT${robot}_CODE`]);
      await find(/^(profile-step|identify)$/, 40);
    },
    { secret: true },
  );
  // Another app in front (a browser check) shows nothing private.
  if (!signedIn && !(await isOpen(/phone|code/i, 1))) await step('in front', () => sleep(1));
  if (!signedIn) throw new Error('Sign-in failed: the rest of this tour needs it');
  if (!(await isOpen('profile-step'))) return;
  await step('new profile', () => find('username-input'));
  await step('profile filled in', async () => {
    await type('username-input', robot === 1 ? 'Robot_One' : 'Robot_Two');
    await type('first-name-input', 'Robot');
    await type('last-name-input', 'Tester');
    await type('email-input', `robot${robot}@example.com`);
    await press('accept-terms');
  });
  await step('profile saved', async () => {
    await press('save-profile');
    await find('identify', 30);
  });
}

/** Offers a game in return, unless a perfect match already filled one in. */
async function sendOffer() {
  if (!(await isOpen('offer-they-want', 5))) await tap(/^give-(?!quick)/);
  await press('offer-send');
}

async function signOut() {
  await step(
    'sign out',
    async () => {
      await launch();
      await tap('tab-profile');
      await tap(/^(Settings|הגדרות)$/);
      await press('sign-out');
      await find('profile-guest', 30);
      await launch();
    },
    { secret: true },
  );
}

/** Lists a PS5 game for trade (on by default), from the + tab. */
async function listGame(title) {
  await step('add a game', () => find('identify'));
  await step('find the game', async () => {
    if (await isOpen('mode-search')) await tap('mode-search');
    await type('game-search-input', title.toLowerCase());
    await find(/^game-\d+$/);
  });
  await step('choose the console', async () => {
    await press(new RegExp(`^${title}$`));
    await find('platform-step');
  });
  await step('listing form', async () => {
    if (await isOpen('pick-platform-ps5')) await tap('pick-platform-ps5');
    await press('identify-continue');
    await find('listing-form');
  });
  await step('add an address', async () => {
    if (await isOpen(/^saved-location-/)) return;
    await press('add-address');
    await type('address-input', 'Dizengoff 50, Tel Aviv');
    hideKeyboard();
    await press('find-address');
    await find('area-preview', 30);
  });
  await step('listing filled in', async () => {
    if (await isOpen('address-form')) await press('save-address');
    await press('condition-like_new');
  });
  await step('published', async () => {
    await press('publish');
    // The first listing asks for notifications, over the "listed" screen.
    await find(/^add-done$|permission_allow_button$/, 40);
    if (await isOpen(/permission_allow_button$/)) await tap(/permission_allow_button$/);
    await find('add-done');
  });
}

module.exports = { listGame, sendOffer, signIn, signOut, start };
