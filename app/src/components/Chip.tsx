import { Pressable, View } from 'react-native';

import { cn } from './cn';
import { Text } from './Text';

export type ChipProps = {
  label: string;
  /** Filter chips: selected state and a press handler. */
  selected?: boolean;
  onPress?: () => void;
  testID?: string;
  className?: string;
};

/** A choice among a few, e.g. a search filter: gold when chosen. Without `onPress` it only shows its label. */
export function Chip({ label, selected = false, onPress, testID, className }: ChipProps) {
  const classes = cn(
    'self-start flex-row items-center justify-center rounded-button border-[3px]',
    onPress ? 'min-h-11 px-3' : 'px-2.5 py-0.5',
    selected ? 'border-primary bg-primary' : 'border-border bg-surface',
    className,
  );
  const text = (
    <Text
      variant="subheading"
      className={cn(
        'text-[21px] leading-[24px]',
        selected ? 'text-on-primary' : 'text-text-primary',
      )}
    >
      {label}
    </Text>
  );

  if (!onPress) {
    return (
      <View testID={testID} className={classes}>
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
      {text}
    </Pressable>
  );
}
