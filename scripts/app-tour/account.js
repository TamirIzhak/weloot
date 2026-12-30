// What a signed-in user does: sign up, list a game, want one, make an offer, and the main screens in Hebrew. Listings
// it makes are removed at the end.
const phone = require('./phone');
const { adb, back, find, hideKeyboard, isOpen, launch, press, search, sleep, step, tap, type } =
  phone;

const ALLOW = 'com.android.permissioncontroller:id/permission_allow_button';

async function signIn(robot) {
  await step('sign-in sheet', async () => {
    await tap('tab-add');
    await find('methods-step');
  });
  await step(
    'phone and code',
    async () => {
      await press('sign-in-phone');
      await type('phone-input', process.env[`ROBOT${robot}_PHONE`]);
      hideKeyboard();
      await tap('send-code');
      await type('code-input', process.env[`ROBOT${robot}_CODE`]);
      await find(/^(profile-step|identify)$/, 40);
    },
    { secret: true },
  );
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

module.exports = async function account() {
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
  await signIn(1);

  await step('add a game', () => find('identify'));
  await step('find the game', async () => {
    if (await isOpen('mode-search')) await tap('mode-search');
    await type('game-search-input', 'elden ring');
    await find(/^game-\d+$/);
  });
  await step('choose the console', async () => {
    hideKeyboard();
    await tap(/^Elden Ring$/);
    await find('platform-step');
  });
  await step('listing form', async () => {
    await press('pick-platform-ps5');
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
    await press('for-trade');
  });
  await step('published', async () => {
    await press('publish');
    await find('add-done', 40);
  });
  await step('want list from search', async () => {
    await launch();
    await tap('tab-search');
    await search('mario kart 8');
    await tap(/^want-/);
  });
  await step('game page', async () => {
    hideKeyboard();
    await tap(/^listing-tile-/);
    await find('listing-detail');
  });
  await step('offer', async () => {
    await press(/^listing-(make-offer|open-chat)$/);
    await find(/^(offer-composer|chat-messages)$/);
  });
  await step('offer sent', async () => {
    if (await isOpen('offer-composer')) await press('offer-send');
    await find(/^chat-messages$|permission_allow_button$/, 40);
  });
  await step('chat', async () => {
    if (await isOpen(ALLOW)) await tap(ALLOW);
    await find('chat-messages');
  });
  await step('home signed in', launch);
  await step('inbox', () => tap('tab-inbox'));
  await step('profile', () => tap('tab-profile'));
  await step('settings', async () => {
    await tap(/^Settings$/);
    await find('settings');
  });
  await step('home in Hebrew', async () => {
    await press('language-he');
    await sleep(8000);
    await launch();
  });
  await step('search in Hebrew', async () => {
    await tap('tab-search');
    await search('zelda');
    await find('search-results');
  });
  await step('nothing found in Hebrew', async () => {
    await search('qwertyzz');
    await find('search-empty');
  });
  await step('add in Hebrew', async () => {
    hideKeyboard();
    await tap('tab-add');
    await find('identify');
  });
  await step('chat in Hebrew', async () => {
    await tap('tab-inbox');
    await tap(/^inbox-row-/);
    await find('chat-messages');
  });
  await step('my listings', async () => {
    back();
    await tap('tab-profile');
    await tap(/^המודעות שלי$/);
    await find('my-listings');
  });
  await step('listing removed', async () => {
    await tap(/^my-listing-/);
    await press('action-remove');
    await press('confirm-action');
  });
};
