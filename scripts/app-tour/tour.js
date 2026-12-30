// Taps through the installed app as a guest and saves a screenshot of each step: tour.js OUTPUT_DIR. A step that
// fails is reported and the tour goes on, so one run shows everything. testIDs are Android resource IDs.
const { execFileSync } = require('node:child_process');
const { mkdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const APP = 'com.weloot.app.dev';
const out = process.argv[2] ?? 'tour';
mkdirSync(out, { recursive: true });

const adb = (...args) =>
  execFileSync('adb', args, { maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** What's on screen: id, text and the center of each element. */
function elements() {
  let xml = '';
  try {
    xml = adb('exec-out', 'uiautomator', 'dump', '/dev/tty').toString();
  } catch {
    return []; // The screen was still moving.
  }
  return [...xml.matchAll(/<node [^>]*>/g)].map(([node]) => {
    const get = (name) => node.match(new RegExp(` ${name}="([^"]*)"`))?.[1] ?? '';
    const [x1, y1, x2, y2] = (get('bounds').match(/\d+/g) ?? [0, 0, 0, 0]).map(Number);
    return { id: get('resource-id'), text: get('text'), x: (x1 + x2) >> 1, y: (y1 + y2) >> 1 };
  });
}

async function find(target, seconds = 20) {
  const matches = (e) =>
    target instanceof RegExp ? target.test(e.id) || target.test(e.text) : e.id === target;
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(500)) {
    const element = elements().find(matches);
    if (element) return element;
  }
  throw new Error(`not on screen: ${target}`);
}
async function tap(target) {
  const { x, y } = await find(target);
  adb('shell', 'input', 'tap', String(x), String(y));
}
async function search(text) {
  await tap('search-input');
  adb('shell', 'input', 'keycombination', '113', '29'); // Ctrl+A
  adb('shell', 'input', 'text', text.replaceAll(' ', '%s'));
  adb('shell', 'input', 'keyevent', '66');
}
async function launch() {
  adb('shell', 'am', 'force-stop', APP);
  adb('shell', 'monkey', '-p', APP, '-c', 'android.intent.category.LAUNCHER', '1');
  await find('tab-bar', 60);
}

let count = 0;
let failed = 0;
async function step(name, action) {
  let result = 'ok';
  try {
    await action();
    await sleep(2500); // Images and carousels.
  } catch (error) {
    result = `FAILED: ${error.message.split('\n')[0]}`;
    failed++;
  }
  const file = `${String(++count).padStart(2, '0')}-${name.replaceAll(' ', '-')}`;
  writeFileSync(path.join(out, `${file}.png`), adb('exec-out', 'screencap', '-p'));
  const texts = elements().flatMap((e) => (e.text ? [e.text] : []));
  writeFileSync(path.join(out, `${file}.txt`), texts.join('\n'));
  console.log(`${file}: ${result}`);
}

async function main() {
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
    adb('shell', 'input', 'keyevent', '4');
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
  await step('profile as a guest', () => tap('tab-profile'));

  const crashes = adb('logcat', '-d', '-b', 'crash').toString();
  writeFileSync(path.join(out, 'crashes.txt'), crashes);
  console.log(crashes.includes(APP) ? 'The app CRASHED (crashes.txt)' : 'No crashes');
  if (failed > 0 || crashes.includes(APP)) process.exitCode = 1;
}
main();
