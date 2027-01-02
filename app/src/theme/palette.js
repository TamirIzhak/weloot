// Single source of design-token values (PRD §3.1). Plain CommonJS so tailwind.config.js can read it;
// TypeScript code imports the typed re-export from ./tokens instead. Brand: "Dragon's hoard", drawn as a game's
// inventory (docs/PRD.md §3): one accent color, gold, for prices, actions and what's chosen.
const colors = {
  bg: '#180E0E',
  surface: '#231515',
  'surface-raised': '#33211C',
  'text-primary': '#FFFFFF',
  'text-secondary': '#D9CBC3',
  'text-muted': '#B39F95',
  border: '#5C3B26',
  primary: '#F2B840',
  'primary-pressed': '#D99C2A',
  accent: '#F2B840',
  success: '#22C55E',
  warning: '#FB923C',
  danger: '#EF4444',
  // Wine: where the user is (the top of a screen) and the swap card, nothing else. Cream: messages.
  header: '#7C2431',
  'header-deep': '#5A1722',
  notice: '#F7DFAE',
  'on-notice': '#2A1210',
  'on-primary': '#2A0B0E',
  'on-accent': '#2A0B0E',
  // The strip with the console's name on a cover, nothing else (owner, 2027-01-01). Our own shades, no logos.
  'console-ps': '#1D55B8',
  'console-nintendo': '#D3262C',
  'console-xbox': '#257A35',
  'on-console': '#FFFFFF',
  // Over a blurred cover, so any game's colours still look like ours.
  'soft-wine': '#3D0F18',
  'soft-gold': '#3A2408',
  // Home's stage only (owner, 2027-01-01): the grounds its scenes play on, the phone in them and the coins' edge.
  'stage-money': '#1F3A34',
  'stage-map': '#F0D9A8',
  'stage-road': '#FFF6DF',
  'stage-phone': '#0C0606',
  'stage-coin': '#C98A22',
};

const radius = { card: 14, button: 14, chip: 999 };

const fontFamily = {
  // Titles and headings; one weight only, never combine with font-bold.
  display: 'Handjet_700Bold',
  regular: 'IBMPlexSansHebrew_400Regular',
  medium: 'IBMPlexSansHebrew_500Medium',
  bold: 'IBMPlexSansHebrew_700Bold',
  black: 'IBMPlexSansHebrew_700Bold',
};

module.exports = { colors, radius, fontFamily };
