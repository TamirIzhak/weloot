import { Text, type TextProps } from './Text';
import { cn } from './cn';

/** A console's name ("PS5") as plain pixel letters: no colored pill, so the covers keep the color. */
export function ConsoleName({
  label,
  className,
  ...props
}: Omit<TextProps, 'children'> & { label: string }) {
  return (
    <Text
      variant="subheading"
      tone="secondary"
      numberOfLines={1}
      className={cn('text-[20px] leading-[24px]', className)}
      {...props}
    >
      {label}
    </Text>
  );
}
