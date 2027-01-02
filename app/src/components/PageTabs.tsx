import { useState } from 'react';
import { I18nManager, Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { colors } from '@/theme/tokens';

import { cn } from './cn';
import { Sign, type SignName } from './Sign';
import { Text } from './Text';

/** Pages side by side under the wine header: the open one is gold and underlined. */
export function PageTabs<Key extends string>({
  tabs,
  open,
  onOpen,
  at,
  compact = false,
  testID,
}: {
  tabs: readonly { key: Key; label: string; sign?: SignName }[];
  open: Key;
  onOpen: (key: Key) => void;
  /** Which page is in view while they're swiped (SwipePages): the line goes along. */
  at?: SharedValue<number>;
  /** Smaller words, where they come with a number. */
  compact?: boolean;
  /** Each tab is `<testID>-<key>`. */
  testID: string;
}) {
  return (
    <View className="flex-row border-b-2 border-text-primary/20" accessibilityRole="tablist">
      {tabs.map(({ key, label, sign }) => {
        const selected = key === open;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onOpen(key)}
            className={cn(
              '-mb-0.5 min-h-12 flex-1 flex-row items-center justify-center gap-1.5 border-b-4 px-1 active:opacity-80',
              selected && !at ? 'border-primary' : 'border-transparent',
            )}
            testID={`${testID}-${key}`}
          >
            {sign ? <Sign name={sign} size={compact ? 22 : 26} /> : null}
            <Text
              variant="subheading"
              numberOfLines={1}
              adjustsFontSizeToFit={compact}
              className={cn(
                compact ? 'shrink text-[17px]' : 'shrink text-[20px]',
                selected ? 'text-accent' : 'text-text-primary',
              )}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
      {at ? <Line at={at} count={tabs.length} /> : null}
    </View>
  );
}

function Line({ at, count }: { at: SharedValue<number>; count: number }) {
  const [width, setWidth] = useState(0);
  const place = useAnimatedStyle(() => ({
    transform: [{ translateX: (at.get() * width * (I18nManager.isRTL ? -1 : 1)) / count }],
  }));
  return (
    <View
      pointerEvents="none"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      className="absolute inset-x-0 -bottom-0.5 h-1 flex-row"
    >
      <Animated.View
        style={[{ width: `${100 / count}%`, backgroundColor: colors.primary }, place]}
      />
    </View>
  );
}
