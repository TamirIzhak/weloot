// What a signed-in user does: sign up, list a game, want one, make an offer, and the main screens in Hebrew. Listings
// it makes are removed at the end.
const { fillGallery, listGame, pickPhotos, sendOffer, signIn, start } = require('./actions');
const {
  back,
  find,
  hideKeyboard,
  isOpen,
  launch,
  press,
  search,
  sleep,
  step,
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
    await tap('my-listings');
    await find(/^my-listing-/);
    await sleep(3000);
  });
  await step('remove a photo later', async () => {
    await tap(/^my-listing-/);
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
    await tap('home-wantlist');
    await sleep(2000);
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
  await step('settings', async () => {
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
    await tap('my-listings');
    await find(/^my-listing-/);
  });
  await step('listing removed', async () => {
    await tap(/^my-listing-/);
    await press('action-remove');
    await press('confirm-action');
  });
};
