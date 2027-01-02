// Draws the made-up town behind "right by you" on Home's stage, in the colors of the app's own map (mapStyle.ts). Not
// a picture of Google's map, which may not be shown without their name, and of nowhere in particular: the listings on it
// are real, their places on it aren't. Needs Playwright and ImageMagick: `node scripts/draw-stage-map.js`.
const { execFileSync } = require('node:child_process');
const { rmSync } = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const { colors } = require('../app/src/theme/palette');

const OUT = path.join(__dirname, '../app/assets/images/home/map.webp');
const W = 1000;
const H = 1800;

// The same town every time.
let seed = 7;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const road = (d, width) =>
  `<path d="${d}" fill="none" stroke="${colors.border}" stroke-width="${width}" stroke-linecap="round"/>`;

const shore = 'M-20 -20H150C120 260 210 420 168 640S96 980 140 1180 60 1560 96 1820H-20Z';
const main = [
  'M230 -20C210 300 300 520 262 800S200 1300 236 1820',
  'M610 -20C560 260 690 520 640 860S560 1380 640 1820',
  'M870 -20C900 400 800 700 860 1000S930 1500 880 1820',
  'M140 300C400 240 640 360 1020 270',
  'M150 720C380 780 700 660 1020 760',
  'M130 1120C420 1060 640 1180 1020 1090',
  'M90 1500C380 1560 700 1440 1020 1530',
];
const streets = [];
for (let y = 20; y < H; y += 58) {
  const from = 190 + random() * 260;
  const to = from + 220 + random() * 480;
  const lean = (random() - 0.5) * 50;
  streets.push(`M${from} ${y}Q${(from + to) / 2} ${y + lean} ${to} ${y + lean / 2}`);
}
for (let x = 200; x < W; x += 54) {
  for (let y = random() * 200; y < H; y += 420) {
    const lean = (random() - 0.5) * 40;
    streets.push(`M${x} ${y}q${lean} 130 ${lean / 2} ${200 + random() * 180}`);
  }
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
<rect width="100%" height="100%" fill="${colors.surface}"/>
${streets.map((d) => road(d, 5)).join('')}${main.map((d) => road(d, 15)).join('')}
<path d="${shore}" fill="${colors.bg}"/></svg>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.setContent(`<body style="margin:0">${svg}</body>`);
  const png = `${OUT}.png`;
  await page.screenshot({ path: png });
  await browser.close();
  execFileSync('convert', [png, '-quality', '82', OUT]);
  rmSync(png);
})();
