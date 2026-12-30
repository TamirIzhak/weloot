import type { ReactNode } from 'react';
import { View } from 'react-native';

import { cn } from './cn';
import { Text } from './Text';

export type BadgeTone = 'accent' | 'primary' | 'success' | 'warning' | 'neutral';

const TONE: Record<BadgeTone, string> = {
  accent: 'text-primary',
  primary: 'text-primary',
  success: 'text-success',
  warning: 'text-warning',
  neutral: 'text-text-secondary',
};

export type BadgeProps = {
  label: string;
  tone?: BadgeTone;
  icon?: ReactNode;
  testID?: string;
  className?: string;
};

/** Compact status label, e.g. "Real photos" (accent), "Perfect match", "Trade". */
export function Badge({ label, tone = 'accent', icon, testID, className }: BadgeProps) {
  return (
    <View
      testID={testID}
      className={cn(
        'self-start flex-row items-center gap-1 rounded-md bg-bg px-2 py-0.5',
        className,
      )}
    >
      {icon}
      <Text variant="caption" className={cn('font-bold text-[11px] leading-[16px]', TONE[tone])}>
        {label}
      </Text>
    </View>
  );
}
