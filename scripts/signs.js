// The app's own signs in colour, one set (owner, 2026-12-31): light gold over dark gold, and the wine W of the chest in
// the logo. On a 24 by 24 square. Drawn by draw-icons.js; the plain lines of the same signs are there.
const LIGHT = '#F3BE52';
const DARK = '#DD9C2E';
const WINE = '#7E1622';

/** The logo's letter, around a point. */
function letter(x, y, height, line) {
  const unit = height / 5.4;
  const points = [
    [-3.5, -2.7],
    [-1.9, 2.7],
    [0, -1.2],
    [1.9, 2.7],
    [3.5, -2.7],
  ].map(([across, down]) => `${(x + across * unit).toFixed(2)} ${(y + down * unit).toFixed(2)}`);
  return `<path d="M${points.join('L')}" fill="none" stroke="${WINE}" stroke-width="${line}"/>`;
}

const around = (turn, far) => {
  const angle = (turn * Math.PI) / 5 - Math.PI / 2;
  return [12 + far * Math.cos(angle), 12.6 + far * Math.sin(angle)].map((v) => v.toFixed(2));
};
/** A sheriff's badge: a star with a ball on each tip. */
const star = `M${Array.from({ length: 10 }, (_, i) => around(i, i % 2 ? 5.6 : 9.3).join(' ')).join('L')}Z`;
const balls = [0, 2, 4, 6, 8]
  .map((i) => around(i, 9.4))
  .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.8"/>`)
  .join('');
const badge = (color) =>
  `<g fill="${color}"><path d="${star}" stroke="${color}" stroke-width="1.2" stroke-linejoin="round"/>${balls}</g>`;

/** A shape in light gold whose lower part is dark. */
const twoTone = (id, from, shape) =>
  `<g fill="${LIGHT}">${shape}</g><clipPath id="${id}"><rect y="${from}" width="48" height="24"/></clipPath><g clip-path="url(#${id})" fill="${DARK}">${shape}</g>`;

const FULL = {
  wanted: `${badge(LIGHT)}<clipPath id="low"><rect y="15.6" width="24" height="9"/></clipPath><g clip-path="url(#low)">${badge(DARK)}</g>${letter(12, 12.7, 5.6, 1.7)}`,
  chest: `<path fill="${LIGHT}" d="M2.4 11.3V9.2a5 5 0 0 1 5-5h9.2a5 5 0 0 1 5 5v2.1z"/><path fill="${DARK}" d="M3 12.6h18v6a1.6 1.6 0 0 1-1.6 1.6H4.6A1.6 1.6 0 0 1 3 18.6z"/><path fill="${LIGHT}" stroke="${WINE}" stroke-width="1.3" stroke-linejoin="round" d="M7.7 7.6h8.6v6.2l-4.3 4-4.3-4z"/>${letter(12, 11.6, 4.4, 1.35)}`,
  swap: `<rect x="4" y="3" width="11" height="13.4" rx="2.4" fill="${DARK}"/><rect x="9" y="7.5" width="11" height="13.4" rx="2.4" fill="${LIGHT}" stroke="${WINE}" stroke-width="1.1"/>${letter(14.5, 14.2, 4.8, 1.5)}<path d="M17.5 2.6h1a2.7 2.7 0 0 1 2.7 2.7v1.3M19.2 4.9l2 2 2-2M6.5 21.4h-1a2.7 2.7 0 0 1-2.7-2.7v-1.3M.8 19.1l2-2 2 2" fill="none" stroke="${LIGHT}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  library: `<path fill="${DARK}" d="M3.2 5.2a1.5 1.5 0 0 1 1.5-1.5H8v16.6H4.7a1.5 1.5 0 0 1-1.5-1.5z"/><path fill="${WINE}" d="M5 6.5h1.3v11H5z"/><rect x="8.7" y="2.8" width="12.3" height="18.4" rx="2" fill="${LIGHT}"/><path fill="${DARK}" d="M8.7 4.8a2 2 0 0 1 2-2v18.4a2 2 0 0 1-2-2z"/>${letter(15.9, 12, 5.8, 1.7)}`,
  inbox: `${twoTone('talk', 14, '<path d="M5.6 3.4h12.8a3.4 3.4 0 0 1 3.4 3.4v7.4a3.4 3.4 0 0 1-3.4 3.4H11l-5 4v-4h-.4a3.4 3.4 0 0 1-3.4-3.4V6.8a3.4 3.4 0 0 1 3.4-3.4z"/>')}${letter(12, 10.3, 5.8, 1.7)}`,
  price: `<g transform="rotate(-18 12 12)">${twoTone('tag', 13.5, '<path d="M1.2 12l5-7.2a2 2 0 0 1 1.6-.8h12.7a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7.8a2 2 0 0 1-1.6-.8z"/>')}<circle cx="5.7" cy="12" r="1.4" fill="${WINE}"/>${letter(14.5, 12, 6.4, 1.9)}</g>`,
  search: `<path d="M16.2 16.2l5 5" stroke="${DARK}" stroke-width="3.6" stroke-linecap="round"/><circle cx="10.2" cy="10.2" r="8" fill="${LIGHT}"/><circle cx="10.2" cy="10.2" r="7" fill="none" stroke="${DARK}" stroke-width="2"/>${letter(10.2, 10.3, 4.6, 1.5)}`,
};
/** The price sign, long enough to write a price on: 48 by 20, the W by its hole. */
const PRICE_TAG = `${twoTone('long', 11.5, '<path d="M1 10l5-7.2a2 2 0 0 1 1.6-.8h37.4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7.6a2 2 0 0 1-1.6-.8z"/>')}<circle cx="5.5" cy="10" r="1.4" fill="${WINE}"/>${letter(13, 10, 6.4, 1.9)}`;
/** Not on the list yet: the badge's edge only, tinted in the app. */
const WANTED_LINE = `<path d="${star}" fill="none" stroke="#fff" stroke-width="1.7" stroke-linejoin="round"/><g fill="#fff">${balls}</g>`;

module.exports = { FULL, PRICE_TAG, WANTED_LINE };
