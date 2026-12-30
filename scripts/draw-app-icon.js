// Draws the app icons and the stash's chest from app/assets/brand (needs Playwright): `node scripts/draw-app-icon.js`. Android crops its
// icon to a circle or a rounded square, so the chest there stays within the middle 61% that always shows.
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const BROWN = '#2E1A14'; // Also android.adaptiveIcon.backgroundColor in app/app.config.ts.
/** [file, drawing, pixels, the drawing's size of the whole, background] */
const FILES = [
  ['app/assets/images/icon.png', 'chest', 1024, 1, BROWN],
  ['app/assets/images/android-icon-foreground.png', 'chest', 1024, 0.665, null],
  ['app/assets/images/android-icon-monochrome.png', 'chest-mono', 1024, 0.665, null],
  ['app/assets/images/favicon.png', 'chest-small', 48, 1, BROWN],
  ['hosting/public/icon.png', 'chest', 192, 1, BROWN],
  // The chest in two parts, so the stash's lid can open.
  ['app/assets/images/chest-lid.png', 'chest-lid', 192, 1, null],
  ['app/assets/images/chest-body.png', 'chest-body', 192, 1, null],
];

async function main() {
  const browser = await chromium.launch();
  for (const [file, drawing, pixels, share, background] of FILES) {
    const svg = readFileSync(path.join(ROOT, 'app/assets/brand', `${drawing}.svg`), 'base64');
    const page = await browser.newPage({ viewport: { width: pixels, height: pixels } });
    await page.setContent(
      `<body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:${background ?? 'transparent'}"><img style="width:${share * 100}%" src="data:image/svg+xml;base64,${svg}">`,
    );
    await page.screenshot({ path: path.join(ROOT, file), omitBackground: !background });
    await page.close();
  }
  await browser.close();
}
void main();
