import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { cn } from './cn';

export type TextVariant = 'title' | 'heading' | 'subheading' | 'body' | 'label' | 'caption';
export type TextTone = 'primary' | 'secondary' | 'muted' | 'accent' | 'danger' | 'success';

const VARIANT: Record<TextVariant, string> = {
  title: 'font-display text-[30px] leading-[33px]',
  heading: 'font-display text-[24px] leading-[27px]',
  subheading: 'font-display text-[20px] leading-[23px]',
  body: 'font-sans text-[16px] leading-[24px]',
  label: 'font-medium text-[14px] leading-[20px]',
  caption: 'font-sans text-[13px] leading-[18px]',
};

const TONE: Record<TextTone, string> = {
  primary: 'text-text-primary',
  secondary: 'text-text-secondary',
  muted: 'text-text-muted',
  accent: 'text-accent',
  danger: 'text-danger',
  success: 'text-success',
};

/** What a class sets, for the kinds a caller may override. */
function kindOf(name: string): string | null {
  if (/^text-(left|right|center|start|end|justify)$/.test(name)) return null;
  if (name.startsWith('text-[')) return 'size';
  if (name.startsWith('text-')) return 'color';
  if (name.startsWith('leading-')) return 'leading';
  if (/^font-(display|sans|medium|bold|black)$/.test(name)) return 'family';
  return null;
}

/**
 * The defaults the caller didn't override. With two classes for the same thing, the stylesheet's order decides, not
 * the order in `className`, so the default has to go (it once made button labels white on gold).
 */
export function textClasses(variant: TextVariant, tone: TextTone, className?: string): string {
  const overridden = new Set((className ?? '').split(/\s+/).map(kindOf));
  const defaults = `${VARIANT[variant]} ${TONE[tone]}`
    .split(' ')
    .filter((name) => !overridden.has(kindOf(name)));
  return cn(...defaults, className);
}

export type TextProps = RNTextProps & {
  variant?: TextVariant;
  tone?: TextTone;
  className?: string;
};

/** App text: Handjet (pixel letters) for titles, headings and buttons, IBM Plex Sans Hebrew for the rest, in every language, with the PRD §3.2 type scale. Default alignment (`auto`) follows the layout direction, so no `text-start` (NativeWind drops it). */
export function Text({ variant = 'body', tone = 'primary', className, ...props }: TextProps) {
  const role = variant === 'title' || variant === 'heading' ? 'header' : undefined;
  return (
    <RNText accessibilityRole={role} className={textClasses(variant, tone, className)} {...props} />
  );
}
