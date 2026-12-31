// A whole swap between two test accounts on one phone: both list a game, one offers, the other accepts, both confirm
// and rate. The listings close with the swap, so nothing is left behind.
const {
  choosePictures,
  fillGallery,
  listGame,
  sendOffer,
  signIn,
  signOut,
  start,
} = require('./actions');
const {
  find,
  hideKeyboard,
  isOpen,
  launch,
  press,
  search,
  sleep,
  step,
  tap,
  type,
} = require('./phone');

const ALLOW = 'com.android.permissioncontroller:id/permission_allow_button';
// Games the sample listings don't have, so the search finds the right one.
const FIRST = 'Gran Turismo 7';
const SECOND = 'Returnal';

async function openChat() {
  await launch();
  await tap('tab-inbox');
  await find(/^inbox-row-/);
  await sleep(5000); // The newest chat moves to the top once the server has answered.
  await tap(/^inbox-row-/);
  await find('chat-messages');
}
/** The swap that just finished: the first chat under "Completed". */
async function openFinished() {
  await launch();
  await tap('tab-inbox');
  await find(/^inbox-row-/);
  await sleep(5000);
  // It asks for the rating at the top, not among the finished ones.
  await tap(/^Rate the swap$/);
  await find('chat-messages');
}
async function rate(who) {
  await step(`${who} rates`, async () => {
    await openFinished();
    await tap('rate-star-5');
    hideKeyboard();
    await tap('rate-send');
    await find('rate-done');
  });
}

module.exports = async function swap() {
  await start();
  fillGallery();
  await signIn(1);
  await listGame(FIRST);
  await signOut();
  await signIn(2);
  await listGame(SECOND);

  await step('Two finds the game', async () => {
    await launch();
    await tap('tab-search');
    await search(FIRST);
    hideKeyboard();
    await tap(/^listing-tile-/, 40);
    await find('listing-detail');
  });
  await step('Two writes an offer', async () => {
    await press('listing-make-offer');
    await find('offer-composer');
  });
  await step('Two sends it', async () => {
    await sendOffer();
    await find(/^chat-messages$|permission_allow_button$/, 40);
    if (await isOpen(ALLOW)) await tap(ALLOW);
    await find('chat-messages');
  });
  await step('Two writes a message', async () => {
    await type('chat-input', 'Hi, can we meet on Friday?');
  });
  // The picture above shows the box over the keyboard; the button is only in reach if it is.
  await step('Two sends the message', async () => {
    await tap('chat-send');
    await find(/^message-/);
  });
  await signOut();

  await signIn(1);
  await step('One sees the offer', async () => {
    await launch();
    await tap('tab-inbox');
    await find(/^inbox-row-/);
  });
  await step('One opens it', openChat);
  await step('One accepts', async () => {
    await tap(/^offer-accept-/);
    await find('deal-header');
  });
  // In a chat that exists: a new account may start only five a day, which several runs use up.
  await step('One sends a photo', async () => {
    hideKeyboard();
    await tap('chat-attach');
    await tap('chat-photos-library');
    await choosePictures(1);
    await find('chat-photos-to-send', 30);
    await tap('chat-send');
    await find('chat-photo', 60);
    if (await isOpen('chat-photos-to-send', 1)) throw new Error('the photo was not sent');
  });
  await step('One says swapped', async () => {
    await tap('deal-swapped');
    await find('deal-waiting', 30);
  });
  await signOut();

  await signIn(2);
  await step('Two is asked to confirm', async () => {
    await openChat();
    await find('deal-confirm-banner');
  });
  await step('Two confirms', async () => {
    await tap('deal-yes');
    await find('rate-card', 30);
  });
  await rate('Two');
  await signOut();
  await signIn(1);
  await rate('One');
  await step('One has a rating', async () => {
    await sleep(5000);
    await launch();
    await tap('tab-profile');
  });
};
