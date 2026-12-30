import { Pressable, View } from 'react-native';

import { colors } from '@/theme/tokens';

import { cn } from './cn';
import { GameIcon, type GameIconName } from './GameIcon';
import { Text } from './Text';

export type ChipProps = {
  label: string;
  icon?: GameIconName;
  /** Filter chips: selected state and a press handler. */
  selected?: boolean;
  onPress?: () => void;
  testID?: string;
  className?: string;
};

/** A choice among a few, e.g. a search filter: gold when chosen. Without `onPress` it only shows its label. */
export function Chip({ label, icon, selected = false, onPress, testID, className }: ChipProps) {
  const classes = cn(
    'self-start flex-row items-center justify-center gap-1.5 rounded-button border-[3px]',
    onPress ? 'min-h-11 px-3' : 'px-2.5 py-0.5',
    selected ? 'border-primary bg-primary' : 'border-border bg-surface',
    className,
  );
  const text = (
    <Text
      variant="subheading"
      textBreakStrategy="simple"
      className={cn(
        'text-[21px] leading-[24px]',
        selected ? 'text-on-primary' : 'text-text-primary',
      )}
    >
      {/* Android can measure this font a hair too narrow and drop the last word: the space leaves it room. */}
      {`${label} `}
    </Text>
  );

  const sign = icon ? (
    <GameIcon name={icon} size={18} color={selected ? colors['on-primary'] : colors.primary} />
  ) : null;

  if (!onPress) {
    return (
      <View testID={testID} className={classes}>
        {sign}
        {text}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="togglebutton"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      testID={testID}
      className={classes}
    >
      {sign}
      {text}
    </Pressable>
  );
}
