// What a signed-in user does: sign up, list a game, want one, make an offer, and the main screens in Hebrew. Listings
// it makes are removed at the end.
const { fillGallery, listGame, pickPhotos, sendOffer, signIn, start } = require('./actions');
const {
  adb,
  back,
  find,
  hideKeyboard,
  isOpen,
  launch,
  press,
  search,
  sleep,
  step,
  swipe,
  tap,
} = require('./phone');

const ALLOW = 'com.android.permissioncontroller:id/permission_allow_button';

module.exports = async function account() {
  await start();
  await signIn(1);
  fillGallery();
  await listGame('Elden Ring');
  await step('photos right after publishing', async () => {
    await press('add-photos');
    await pickPhotos(2, [0, 1]);
  });
  await step('then the listing with its photos', async () => {
    await press('photos-done');
    await find('listing-gallery', 30);
  });
  await step('my listings shows the photo', async () => {
    await launch();
    await tap('tab-profile');
    await tap('my-library');
    await find(/^my-listing-/);
    await sleep(3000);
  });
  await step('remove a photo later', async () => {
    await tap(/^manage-/);
    await press('action-photos');
    await tap('photo-remove-0', 30);
    await sleep(2000);
    if (await isOpen('photo-0', 1)) throw new Error('the removed photo is still there');
  });
  await step('add one later', async () => {
    await sleep(8000); // The server frees the slot.
    await pickPhotos(1, [0]);
    await press('photos-done');
  });
  await step('want list from search', async () => {
    await launch();
    await tap('tab-search');
    await search('hogwarts');
    await tap(/^want-/);
  });
  await step('want list from home', async () => {
    await launch();
    await tap('home-stash');
    await find('games-tab-library');
    await find('want-add');
    await tap('games-tab-wantlist');
    await find(/^want-(copies|none)-/);
  });
  await step('back to the search', async () => {
    await launch();
    await tap('tab-search');
    await search('hogwarts');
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
    if (await isOpen('offer-composer')) await sendOffer();
    await find(/^chat-messages$|permission_allow_button$/, 40);
  });
  await step('chat', async () => {
    if (await isOpen(ALLOW)) await tap(ALLOW);
    await find('chat-messages');
  });
  await step('chat menu', async () => {
    await tap('chat-menu');
    await find('chat-report');
  });
  // Opened, never sent.
  await step('report a person', async () => {
    await tap('chat-report');
    await find('report-screen');
  });
  await step('home signed in', launch);
  await step('inbox', () => tap('tab-inbox'));
  await step('profile', () => tap('tab-profile'));
  await step('Quick Match explains itself', async () => {
    await tap('tab-index');
    await press('home-quick-match');
    // It asks once per account.
    if (await isOpen(/^quick-card-/, 10)) await tap('quick-match-info');
    await find('quick-match-intro');
  });
  await step('first game', async () => {
    if (await isOpen('quick-match-start', 1)) {
      // Already chosen when the account has answered before.
      await tap('quick-match-start');
      if (!(await isOpen(/^quick-card-/, 15))) {
        await tap('quick-match-console-ps5');
        await tap('quick-match-start');
      }
    }
    await find(/^quick-card-/, 30);
  });
  const shown = [];
  const changed = async (answer) => {
    const before = (await find(/^quick-card-/)).id;
    shown.push(before);
    await answer();
    await sleep(1500);
    if (await isOpen(new RegExp(`^${before}$`), 1)) throw new Error('the same game is still there');
  };
  await step('swipe right wants it', () => changed(() => swipe(/^quick-card-/, 600)));
  await step('swipe left hides it', () => changed(() => swipe(/^quick-card-/, -600)));
  await step('have it', () => changed(() => tap('quick-match-have')));
  await step('undo', async () => {
    await tap('quick-match-undo');
    await find(shown[2]);
  });
  await step('to the end of the round', async () => {
    await tap('quick-match-have');
    await sleep(1500);
    for (let i = 0; i < 10 && (await isOpen(/^quick-card-/, 2)); i++) {
      await tap(i % 2 ? 'quick-match-have' : 'quick-match-skip');
      await sleep(1200);
    }
    await find('quick-match-end', 40);
  });
  await step('back out of Quick Match', async () => {
    // Leaving it once crashed the app; starting the app again, as the next step does, hid that.
    adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
    await sleep(1500);
    if (await isOpen('app-error-boundary', 2)) throw new Error('the error screen');
    await find('tab-bar');
  });
  await step('my library', async () => {
    await launch();
    await tap('tab-profile');
    await press('my-library');
    await find('library');
  });
  await step('remove asks first', async () => {
    await press(/^owned-remove-/); // The games not listed are below the listings.
    await find('owned-remove-confirm');
  });
  await step('settings', async () => {
    await launch();
    await tap('tab-profile');
    await tap(/^(Settings|הגדרות)$/);
    await find('settings');
  });
  await step('distance bar', async () => {
    await press('radius');
    await sleep(1000);
  });
  await step('home in Hebrew', async () => {
    await press('language-he');
    await sleep(8000);
    await launch();
  });
  await step('search in Hebrew', async () => {
    await tap('tab-search');
    await search('elden ring');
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
    hideKeyboard();
    await tap('tab-inbox');
    await tap(/^inbox-row-/);
    await find('chat-messages');
  });
  await step('my listings', async () => {
    back();
    await tap('tab-profile');
    await tap('my-library');
    await find(/^my-listing-/);
  });
  await step('listing removed', async () => {
    await tap(/^manage-/);
    await press('action-remove');
    await press('confirm-action');
  });
};
