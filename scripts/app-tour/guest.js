// Everything a guest can do.
const {
  adb,
  back,
  find,
  hideKeyboard,
  isOpen,
  key,
  launch,
  press,
  scrollTo,
  search,
  sleep,
  step,
  tap,
} = require('./phone');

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
  await step('pull home down', async () => {
    // Slowly, so the picture is likely taken while the chest hops.
    adb('shell', 'input', 'swipe', '540', '900', '540', '1900', '900');
  });
  await step('other games after the pull', async () => {
    await sleep(3000);
    // A pull isn't a tap: Home is still in front.
    await find('home-search');
  });
  await step('home further down', () => scrollTo(/^home-(bargains|genres)$/));
  await step('whole category', async () => {
    await press(/^home-(bargains|new)-all$/);
    await find('feed-grid');
  });
  await step('only Switch at home', async () => {
    await launch();
    await tap('home-console-switch');
    await sleep(2000);
  });
  await step('all consoles again', () => tap('home-console-all'));
  await step('search from home, ready to type', async () => {
    await tap('home-search');
    await sleep(1500);
  });
  await step('search', async () => {
    await launch();
    await tap('tab-search');
  });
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
  await step('search inside a word', async () => {
    await search('rio');
    await find('search-results');
  });
  await step('several games fit', async () => {
    await search('riot');
    await find('empty-did-you-mean');
  });
  await step('search nonsense', async () => {
    await search('qwertyzz');
    await find('grid-more');
  });
  await step('filters', () => tap('search-filters-toggle'));
  await step('filter by genre', async () => {
    await press('filter-distance');
    await press('filter-genres-open');
    await press('filter-genre-rpg');
    await press('filter-genre-adventure');
  });
  await step('back to all filters', async () => {
    await tap('genres-back');
    await press('filter-platform-ps5');
    await press('filter-platform-switch');
    await sleep(3000); // The button says how many games match.
  });
  await step('genre results', async () => {
    await press('filters-done');
    await find(/^search-(results|empty)$/);
  });
  await step('take a filter off', async () => {
    await tap('active-filter-platforms');
    await find(/^search-(results|empty)$/);
  });
  await step('newest first', async () => {
    if (!(await isOpen('search-sort'))) return; // Nothing found: nothing to sort.
    await tap('search-sort');
    await tap('filter-sort-new');
    await find('search-results');
  });
  await step('results on a map', async () => {
    await launch();
    await tap('home-search');
    await sleep(1000);
    hideKeyboard();
    await press('search-browse-all');
    await tap('search-map-toggle');
    await find('results-map');
    await sleep(12_000); // The map's own tiles load.
  });
  await step('games at a place', async () => {
    // Google's map draws its own markers, so they aren't elements: Tel Aviv's is here on this phone.
    adb('shell', 'input', 'tap', '532', '1508');
    await find(/^(map-selection|listing-detail)$/);
  });
  await step('a game from the map, and back to the same map', async () => {
    if (await isOpen('map-selection', 1)) await tap(/^listing-tile-/);
    await find('listing-detail');
    back();
    await find('results-map');
    await sleep(3000);
  });
  await step('back to the list', async () => {
    await tap('search-list-toggle');
    await find('search-results');
  });
  await step('the icon among the apps', async () => {
    key(3);
    await sleep(1500);
    adb('shell', 'input', 'swipe', '540', '1900', '540', '500', '300');
    await sleep(2500);
    adb('shell', 'input', 'swipe', '540', '1900', '540', '500', '300'); // W is at the end of the list.
    await sleep(2500);
  });
  await step('add as a guest', async () => {
    await launch();
    await tap(/^tab-add/);
    await find('methods-step');
  });
  await step('sign-in in Hebrew', async () => {
    await tap('sign-in-language-he');
    await sleep(8000);
    await find('methods-step', 60);
    await find('sign-in-language-en');
  });
  await step('sign-in back in English', async () => {
    await tap('sign-in-language-en');
    await sleep(8000);
    await find('sign-in-language-he', 60);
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
