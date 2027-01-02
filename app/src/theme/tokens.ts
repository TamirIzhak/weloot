// Typed access to the design tokens for code that can't use Tailwind classes (e.g. icon colors, navigation themes,
// animated styles). Values live in ./palette.js, shared with tailwind.config.js.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const palette = require('./palette') as {
  colors: Record<ColorToken, string>;
  radius: Record<'card' | 'button' | 'chip', number>;
  fontFamily: Record<'display' | 'regular' | 'medium' | 'bold' | 'black', string>;
};

export type ColorToken =
  | 'bg'
  | 'surface'
  | 'surface-raised'
  | 'text-primary'
  | 'text-secondary'
  | 'text-muted'
  | 'border'
  | 'primary'
  | 'primary-pressed'
  | 'accent'
  | 'success'
  | 'warning'
  | 'danger'
  | 'header'
  | 'header-deep'
  | 'soft-wine'
  | 'soft-gold'
  | 'notice'
  | 'on-notice'
  | 'on-primary'
  | 'on-accent'
  | 'console-ps'
  | 'console-nintendo'
  | 'console-xbox'
  | 'on-console'
  | 'stage-money'
  | 'stage-map'
  | 'stage-road'
  | 'stage-phone'
  | 'stage-coin';

export const colors = palette.colors;
export const radius = palette.radius;
export const fontFamily = palette.fontFamily;

/** Sign-in services' own colours, only for their logos: their rules don't allow others. */
export const brandColors = { facebook: '#0866FF', discord: '#5865F2', plate: '#FFFFFF' } as const;
