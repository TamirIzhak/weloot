// Draws the app's own icons (app/src/components/GameIcon.tsx) into app/assets/images/icons: white lines on nothing,
// tinted in the app. Needs Playwright: `node scripts/draw-icons.js`. No console makers' logos (trademarks).
const { mkdirSync, readFileSync } = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const OUT = path.join(__dirname, '../app/assets/images/icons');
const DISC = 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z';
/** Lines on a 24 by 24 square. */
const ICONS = {
  trade: 'M4 8h15l-4-4M20 16H5l4 4',
  sale: 'M3 11V4h7l11 10-7 7zM7.5 8h.01',
  distance: 'M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11zM12 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  photos: 'M3 7h4l2-3h6l2 3h4v12H3zM12 9.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  case: 'M5 3h14v18H5zM9 3v18M12.5 7.5h3',
  disc: `${DISC}M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z`,
  cartridge: 'M5 3h11l3 3v15H5zM9 3v7h6V3M9 21v-4h6v4',
  filter: 'M4 6h16M7 12h10M10 18h4',
  sort: 'M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4',
  new_sealed: 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9',
  like_new: 'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z',
  good: `${DISC}M8 12l3 3 5-6`,
  acceptable: `${DISC}M7.5 13c1.5-3 3.2-3 4.5-1s3 2 4.5-1`,
  rpg: 'M20 4v4l-9 9-4-4 9-9zM5 12l7 7M8 16l-4 4',
  adventure: `${DISC}M16 8l-2.5 5.5L8 16l2.5-5.5z`,
  shooter: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 2v6M12 16v6M2 12h6M16 12h6',
  sport:
    'M7 4h10v6a5 5 0 0 1-10 0zM7 6H3.5c0 3 1.5 5 3.5 5M17 6h3.5c0 3-1.5 5-3.5 5M12 15v5M8 20h8',
  racing: 'M5 21V4h14l-3 4.5 3 4.5H5',
  platformer: 'M3 20h5v-5h5v-5h5V5h3',
  fighting: 'M13 3L5 13h6l-1 8 8-10h-6z',
  strategy: 'M6 4v4l2 2v7l-2 3h12l-2-3v-7l2-2V4h-3v2h-2V4h-2v2H9V4z',
  simulator: 'M4 17a9 9 0 1 1 16 0M12 14l4-5M4 17h3M17 17h3M12 5v2',
  puzzle: 'M4 8h4.5a2.5 2.5 0 1 1 4 0H16v4a2.5 2.5 0 1 1 0 4v4H4z',
  party: 'M4 4h16v16H4zM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01',
  indie: 'M7 4h10l4 5-9 11L3 9zM3 9h18',
};

/** Drawn finer and rounder, for the tab bar. Two cards changing places, one over the other (owner, 2026-12-31). */
const ROUND = {
  swap: 'M9.7 15.8H6.8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h5.5a2 2 0 0 1 2 2v2.4M11.7 8.2h5.5a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-5.5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM17.5 3h1a2.7 2.7 0 0 1 2.7 2.7V7M19.2 5.4l2 2 2-2M6.5 21h-1a2.7 2.7 0 0 1-2.7-2.7V17M.8 18.6l2-2 2 2',
};
/** A wanted game: a sheriff's badge, which is also the star other apps mark favourites with (owner, 2026-12-31). */
function badge(filled) {
  const at = (turn, far) => {
    const angle = (turn * Math.PI) / 5 - Math.PI / 2;
    return [12 + far * Math.cos(angle), 12.6 + far * Math.sin(angle)].map((v) => v.toFixed(2));
  };
  const line = Array.from({ length: 10 }, (_, i) => at(i, i % 2 ? 5.4 : 9.4).join(' ')).join('L');
  const tips = [0, 2, 4, 6, 8].map((i) => at(i, 9.5));
  const balls = tips.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.8"/>`).join('');
  // W for WeLoot, and for Wanted: the same as on the chest.
  const letter =
    '<path d="M8.5 10.2L10.1 15.6L12 11.7L13.9 15.6L15.5 10.2" fill="none" stroke="#000" stroke-width="1.5"/>';
  return filled
    ? `<mask id="letter"><rect width="24" height="24" fill="#fff"/>${letter}</mask><g mask="url(#letter)" fill="#fff"><path d="M${line}Z" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/>${balls}</g>`
    : `<path d="M${line}Z" fill="none" stroke="#fff" stroke-width="1.7" stroke-linejoin="round"/><g fill="#fff">${balls}</g>`;
}
const SHARP_LINE = 'stroke-width="2.2" stroke-linecap="square" stroke-linejoin="miter"';
const ROUND_LINE = 'stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';

const NOTIFICATION = path.join(OUT, '../notification');
const NOTIFICATION_SIZES = { mdpi: 24, hdpi: 36, xhdpi: 48, xxhdpi: 72, xxxhdpi: 96 };

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 128, height: 128 } });
  for (const [name, d] of Object.entries({ ...ICONS, ...ROUND })) {
    await page.setContent(
      `<body style="margin:0"><svg width="128" height="128" viewBox="0 0 24 24" fill="none" stroke="#fff" ${name in ROUND ? ROUND_LINE : SHARP_LINE}><path d="${d}"/></svg>`,
    );
    await page.screenshot({ path: path.join(OUT, `${name}.png`), omitBackground: true });
  }
  for (const [name, filled] of [
    ['wanted-outline', false],
    ['wanted-filled', true],
  ]) {
    await page.setContent(
      `<body style="margin:0"><svg width="128" height="128" viewBox="0 0 24 24">${badge(filled)}</svg>`,
    );
    await page.screenshot({ path: path.join(OUT, `../${name}.png`), omitBackground: true });
  }
  // The chest beside a notification (app/plugins/withNotificationIcon.js), in Android's sizes for 24 points.
  mkdirSync(NOTIFICATION, { recursive: true });
  const chest = readFileSync(path.join(OUT, '../chest-outline.png'), 'base64');
  for (const [size, pixels] of Object.entries(NOTIFICATION_SIZES)) {
    await page.setViewportSize({ width: pixels, height: pixels });
    await page.setContent(
      `<body style="margin:0"><img style="display:block;width:100%" src="data:image/png;base64,${chest}">`,
    );
    await page.screenshot({ path: path.join(NOTIFICATION, `${size}.png`), omitBackground: true });
  }
  await browser.close();
}
void main();
