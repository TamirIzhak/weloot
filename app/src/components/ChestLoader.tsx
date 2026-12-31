import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { ChestIcon } from './ChestIcon';
import { Text } from './Text';

const SIZE = 72;
/** One hop and the rest after it. */
export const HOP_MS = 900;

/** The chest hops and lands: `p` goes from 0 to 1 in `HOP_MS`. */
export function hopping(p: number) {
  'worklet';
  return [
    { translateY: interpolate(p, [0, 0.12, 0.35, 0.58, 1], [0, 0, -20, 0, 0], 'clamp') },
    { rotate: `${interpolate(p, [0.12, 0.25, 0.45, 0.58], [0, -7, 7, 0], 'clamp')}deg` },
    // Crouches before the hop, flattens on landing.
    {
      scaleY: interpolate(p, [0, 0.12, 0.3, 0.58, 0.66, 0.8], [1, 0.86, 1, 1, 0.84, 1], 'clamp'),
    },
  ];
}

/** Waiting, with the stash's chest: it hops and lands again and again, with a word under it. */
export function ChestLoader({ label, testID }: { label: string; testID?: string }) {
  const still = useReducedMotion();
  const progress = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    progress.set(withRepeat(withTiming(1, { duration: HOP_MS, easing: Easing.linear }), -1));
    return () => cancelAnimation(progress);
  }, [progress, still]);
  const hop = useAnimatedStyle(() => ({ transform: hopping(progress.get()) }));
  return (
    <View
      className="items-center gap-2"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      testID={testID}
    >
      <Animated.View style={[{ transformOrigin: '50% 90%' }, hop]}>
        <ChestIcon filled size={SIZE} />
      </Animated.View>
      <Text variant="subheading">{label}</Text>
    </View>
  );
}
