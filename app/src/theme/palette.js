// Single source of design-token values (PRD §3.1). Plain CommonJS so tailwind.config.js can read it;
// TypeScript code imports the typed re-export from ./tokens instead. Brand: "Dragon's hoard".
const colors = {
  bg: '#180E0E',
  surface: '#261818',
  'surface-raised': '#352323',
  'text-primary': '#FFFFFF',
  'text-secondary': '#CFC0BA',
  'text-muted': '#A8958F',
  border: '#4A3331',
  primary: '#F2B840',
  'primary-pressed': '#D99C2A',
  accent: '#FFE1A0',
  success: '#22C55E',
  warning: '#FB923C',
  danger: '#EF4444',
  'on-primary': '#2A0B0E',
  'on-accent': '#2A0B0E',
  ps: '#0070D1',
  xbox: '#107C10',
  nintendo: '#E60012',
};

const radius = { card: 16, button: 12, chip: 999 };

const fontFamily = {
  // Titles and headings; one weight only, never combine with font-bold.
  display: 'SuezOne_400Regular',
  regular: 'Rubik_400Regular',
  medium: 'Rubik_500Medium',
  bold: 'Rubik_700Bold',
  black: 'Rubik_800ExtraBold',
};

module.exports = { colors, radius, fontFamily };
