import { Pressable, View } from 'react-native';

import { cn } from './cn';
import { Text } from './Text';

/** One of a few, side by side: the chosen one is gold. */
export function Segments<Key extends string>({
  options,
  value,
  onChange,
  label,
  className,
  testID,
}: {
  options: readonly { key: Key; label: string }[];
  value: Key;
  onChange: (key: Key) => void;
  /** What's being chosen, for screen readers. */
  label: string;
  className?: string;
  /** Each option is `<testID>-<key>`. */
  testID: string;
}) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      className={cn('flex-row gap-1 rounded-2xl p-1', className)}
      testID={testID}
    >
      {options.map((option) => {
        const selected = option.key === value;
        return (
          <Pressable
            key={option.key}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.key)}
            className={cn(
              'min-h-[46px] flex-1 items-center justify-center rounded-xl px-1 active:opacity-80',
              selected && 'bg-primary',
            )}
            testID={`${testID}-${option.key}`}
          >
            <Text
              variant="subheading"
              numberOfLines={1}
              className={cn('text-[18px]', selected ? 'text-on-primary' : 'text-text-primary')}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
