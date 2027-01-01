import { useState } from 'react';
import { useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { useAnimatedReaction, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

/** Turns on once the part is well on screen, and stays on. `onLayout` goes on the part, a direct child of the page. */
export function useSeen(scrollY: SharedValue<number>) {
  const { height } = useWindowDimensions();
  const [seen, setSeen] = useState(false);
  const bottom = useSharedValue(-1);
  useAnimatedReaction(
    () => bottom.get() > 0 && scrollY.get() + height > bottom.get(),
    (now, before) => {
      if (now && !before) scheduleOnRN(setSeen, true);
    },
  );
  const onLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) =>
    bottom.set(layout.y + layout.height * 0.8);
  return { seen, onLayout };
}
