// Everything a guest can do.
const { adb, back, find, launch, search, sleep, step, tap } = require('./phone');

module.exports = async function guest() {
  await step('first start', launch);
  await sleep(30_000); // The first start downloads the newest update; the next one shows it.
  await step('home after update', launch);
  await step('choose location', () => tap('location-chip'));
  await step('city search', async () => {
    await tap(/^browse-city.*-input$/);
    adb('shell', 'input', 'text', 'Tel%sAviv');
    await find(/^browse-city.*-5000$/);
  });
  await step('home in Tel Aviv', async () => {
    await tap(/^browse-city.*-5000$/);
    await find('tab-bar');
  });
  await step('search', () => tap('tab-search'));
  await step('search Elden Ring', async () => {
    await search('elden ring');
    await find('search-results');
  });
  await step('game page', () => tap(/^listing-tile-/));
  await step('back to results', async () => {
    back();
    await find('search-results');
  });
  await step('search a game nobody listed', async () => {
    await search('chrono trigger');
    await find('search-empty');
  });
  await step('search nonsense', async () => {
    await search('qwertyzz');
    await find(/^(empty-available|empty-did-you-mean|suggested-games)$/);
  });
  await step('filters', () => tap('search-filters-toggle'));
  await step('add as a guest', async () => {
    await tap('filters-done');
    await tap(/^tab-add/);
    await find('methods-step');
  });
  await step('inbox as a guest', async () => {
    await launch();
    await tap('tab-inbox');
  });
  await step('profile as a guest', async () => {
    await launch();
    await tap('tab-profile');
  });
};
