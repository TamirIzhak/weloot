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

const FULL = {
  wanted: `${badge(LIGHT)}<clipPath id="low"><rect y="15.6" width="24" height="9"/></clipPath><g clip-path="url(#low)">${badge(DARK)}</g>${letter(12, 12.7, 5.6, 1.7)}`,
  chest: `<path fill="${LIGHT}" d="M2.4 11.3V9.2a5 5 0 0 1 5-5h9.2a5 5 0 0 1 5 5v2.1z"/><path fill="${DARK}" d="M3 12.6h18v6a1.6 1.6 0 0 1-1.6 1.6H4.6A1.6 1.6 0 0 1 3 18.600z"/><path fill="${LIGHT}" stroke="${WINE}" stroke-width="1.3" stroke-linejoin="round" d="M7.700 7.600h8.600v6.200l-4.300 4-4.300-4z"/>${letter(12, 11.6, 4.4, 1.35)}`,
  swap: `<rect x="4" y="3" width="11" height="13.4" rx="2.4" fill="${DARK}"/><rect x="9" y="7.500" width="11" height="13.400" rx="2.4" fill="${LIGHT}" stroke="${WINE}" stroke-width="1.1"/>${letter(14.5, 14.2, 4.8, 1.5)}<path d="M17.500 2.600h1a2.700 2.700 0 0 1 2.700 2.700v1.300M19.200 4.900l2 2 2-2M6.500 21.400h-1a2.700 2.700 0 0 1-2.700-2.700v-1.300M.8 19.100l2-2 2 2" fill="none" stroke="${LIGHT}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`,
};
/** Not on the list yet: the badge's edge only, tinted in the app. */
const WANTED_LINE = `<path d="${star}" fill="none" stroke="#fff" stroke-width="1.7" stroke-linejoin="round"/><g fill="#fff">${balls}</g>`;

module.exports = { FULL, WANTED_LINE };
