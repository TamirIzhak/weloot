import { View } from 'react-native';

import { cn } from './cn';
import { Text } from './Text';

const BLOCKS = Array.from({ length: 10 }, (_, i) => i);

/** One line of a game's stats, like an item's in a role-playing game: name, 10 blocks, and the value in words. */
export function StatBar({
  label,
  level,
  value,
  testID,
}: {
  label: string;
  /** Filled blocks, 0-10. */
  level: number;
  value: string;
  testID?: string;
}) {
  return (
    <View
      className="flex-row items-center gap-3"
      accessible
      accessibilityLabel={`${label}: ${value}`}
      testID={testID}
    >
      <Text variant="subheading" className="w-20 text-[22px]" numberOfLines={1}>
        {label}
      </Text>
      <View className="flex-1 flex-row gap-[3px]">
        {BLOCKS.map((i) => (
          <View
            key={i}
            className={cn(
              'h-3.5 flex-1 rounded-[4px]',
              i < level ? 'bg-text-muted' : 'bg-surface-raised',
            )}
          />
        ))}
      </View>
      <Text variant="caption" className="w-28 font-medium" numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}
