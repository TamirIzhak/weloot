// Drives the app on a connected Android phone or emulator through adb. testIDs are Android resource IDs. A step that
// fails is reported and the tour goes on, so one run shows everything.
const { execFileSync } = require('node:child_process');
const { mkdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const APP = 'com.weloot.app.dev';
const out = process.argv[3] ?? 'tour';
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
    return {
      id: get('resource-id'),
      text: get('text'),
      x: (x1 + x2) >> 1,
      y: (y1 + y2) >> 1,
      top: y1,
    };
  });
}

async function find(target, seconds = 20) {
  const matches = (e) =>
    target instanceof RegExp
      ? target.test(e.id) || (target.test(e.text) && !e.id.endsWith('-input'))
      : e.id === target;
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(500)) {
    const element = elements().find(matches);
    if (element) return element;
  }
  throw new Error(`not on screen: ${target}`);
}
async function tap(target, seconds) {
  const { x, y } = await find(target, seconds);
  adb('shell', 'input', 'tap', String(x), String(y));
}
const key = (...codes) => adb('shell', 'input', 'keyevent', ...codes.map(String));
const back = () => key(4);
const isOpen = (target, seconds = 3) =>
  find(target, seconds).then(
    () => true,
    () => false,
  );
function hideKeyboard() {
  if (adb('shell', 'dumpsys', 'input_method').includes('mInputShown=true')) back();
}
/** Replaces a field's text (ASCII only, as `input text` allows). */
async function type(target, text) {
  await tap(target);
  adb('shell', 'input', 'keycombination', '113', '29'); // Ctrl+A
  adb('shell', 'input', 'text', `'${text.replaceAll(' ', '%s')}'`);
}
/** Drags sideways across the middle of something, as a thumb does. */
async function swipe(target, dx) {
  const { x, y } = await find(target);
  const from = Math.round(x - dx / 2);
  adb('shell', 'input', 'swipe', ...[from, y, from + dx, y, 250].map(String));
}
async function search(text) {
  await type('search-input', text);
  key(66);
}
/** Whether the tab bar or its raised + covers an element: a tap there would open another tab. */
function isCovered({ y }) {
  const bar = elements().find((e) => e.id === 'tab-bar');
  if (y > 2280) return true; // The phone's own bar (Pixel 6: 2400 px high) takes taps there.
  return bar !== undefined && y > bar.top - 110;
}
/** Scrolls down until something is on screen, clear of the tab bar. */
async function scrollTo(target) {
  hideKeyboard();
  for (let i = 0; i < 8; i++) {
    const element = await find(target, 2).catch(() => null);
    if (element && !isCovered(element)) return;
    adb('shell', 'input', 'swipe', '540', '1500', '540', '800', '400');
    await sleep(700);
  }
  throw new Error(`not found by scrolling: ${target}`);
}
/** Scrolls to something and taps it once the list has stopped: a tap on a moving list only stops it. */
async function press(target) {
  await scrollTo(target);
  for (let before = await find(target); ;) {
    await sleep(600);
    const now = await find(target);
    if (now.x === before.x && now.y === before.y) break;
    before = now;
  }
  await tap(target);
}
/** The open screens of all apps, by component name only (nothing private), front first. */
const screens = () =>
  adb('shell', 'dumpsys', 'activity', 'activities')
    .toString()
    .split('\n')
    .filter((line) => /topResumedActivity|Hist +#/.test(line))
    .map((line) => line.match(/ ([\w.]+\/[\w.$]+)/)?.[1] ?? '?')
    .join(', ');
/** Brings the app back to the front without restarting it. */
const resume = () =>
  adb('shell', 'monkey', '-p', APP, '-c', 'android.intent.category.LAUNCHER', '1');
async function launch() {
  adb('shell', 'am', 'force-stop', APP);
  adb('shell', 'monkey', '-p', APP, '-c', 'android.intent.category.LAUNCHER', '1');
  await find('tab-bar', 60);
}

let count = 0;
let failed = 0;
/** `secret` steps show sign-in details, so they leave no screenshot. */
async function step(name, action, { secret = false } = {}) {
  let result = 'ok';
  try {
    await action();
    await sleep(2500); // Images and carousels.
  } catch (error) {
    result = `FAILED: ${error.message.split('\n')[0]}`;
    failed++;
    const focus = adb('shell', 'dumpsys', 'window')
      .toString()
      .match(/mCurrentFocus=.*?([\w.]+)\//);
    result += ` (in front: ${focus?.[1] ?? 'unknown'})`;
  }
  const file = `${String(++count).padStart(2, '0')}-${name.replaceAll(' ', '-')}`;
  console.log(`${file}: ${result}`);
  if (secret) return result === 'ok';
  writeFileSync(path.join(out, `${file}.png`), adb('exec-out', 'screencap', '-p'));
  const texts = elements().flatMap((e) => (e.text ? [e.text] : []));
  writeFileSync(path.join(out, `${file}.txt`), texts.join('\n'));
  return result === 'ok';
}

/** Reports crashes and sets the exit code. */
function finish() {
  const crashes = adb('logcat', '-d', '-b', 'crash').toString();
  const crashed = crashes.includes(APP);
  if (crashed) writeFileSync(path.join(out, 'crashes.txt'), crashes);
  console.log(crashed ? 'The app CRASHED (crashes.txt)' : 'No crashes');
  if (failed > 0 || crashed) process.exitCode = 1;
}

module.exports = {
  adb,
  back,
  elements,
  find,
  finish,
  hideKeyboard,
  isOpen,
  key,
  launch,
  press,
  resume,
  screens,
  scrollTo,
  search,
  sleep,
  step,
  swipe,
  tap,
  type,
};
