import { Pressable, View } from 'react-native';

import { cn } from './cn';
import { Text } from './Text';

/** Pages side by side under the wine header: the open one is gold and underlined. */
export function PageTabs<Key extends string>({
  tabs,
  open,
  onOpen,
  testID,
}: {
  tabs: readonly { key: Key; label: string }[];
  open: Key;
  onOpen: (key: Key) => void;
  /** Each tab is `<testID>-<key>`. */
  testID: string;
}) {
  return (
    <View className="flex-row border-b-2 border-text-primary/20" accessibilityRole="tablist">
      {tabs.map(({ key, label }) => {
        const selected = key === open;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onOpen(key)}
            className={cn(
              '-mb-0.5 min-h-12 flex-1 items-center justify-center border-b-4 px-1 active:opacity-80',
              selected ? 'border-primary' : 'border-transparent',
            )}
            testID={`${testID}-${key}`}
          >
            <Text
              variant="subheading"
              numberOfLines={1}
              className={cn('text-[23px]', selected ? 'text-accent' : 'text-text-primary')}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
