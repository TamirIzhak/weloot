import { useEffect } from 'react';
import { View } from 'react-native';
import {
  cancelAnimation,
  Easing,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Text } from '@/components';

import { GoldChest } from './GoldChest';

const SIZE = 72;

/** Waiting, with the stash's chest: its lid opens and shuts again and again, with a word under it. */
export function ChestLoader({ label, testID }: { label: string; testID?: string }) {
  const still = useReducedMotion();
  const open = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    open.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: 220, easing: Easing.out(Easing.quad) }),
          withDelay(120, withTiming(0, { duration: 160, easing: Easing.in(Easing.quad) })),
          withDelay(200, withTiming(0, { duration: 0 })),
        ),
        -1,
      ),
    );
    return () => cancelAnimation(open);
  }, [open, still]);
  return (
    <View
      className="items-center gap-2"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      testID={testID}
    >
      {/* Room above for the open lid. */}
      <View style={{ width: SIZE, height: SIZE, marginTop: SIZE * 0.3, direction: 'ltr' }}>
        <GoldChest size={SIZE} open={open} />
      </View>
      <Text variant="subheading">{label}</Text>
    </View>
  );
}
