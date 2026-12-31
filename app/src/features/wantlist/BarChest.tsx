import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { coverUrl } from '@/features/catalog/igdbImages';
import { feel } from '@/features/feel/feel';

import { useChestDrop } from './chestDrop';
import { CHEST_OPENING_MS, lidOpen, SHUTS, slam } from './chestMotion';
import { ChestSparks } from './ChestSparks';
import { GoldChest } from './GoldChest';

const SIZE = 80;
const COVER = { width: 48, height: 64 };
/** From the bottom of the screen's safe part to the middle of the chest. */
const MIDDLE = 57;

/**
 * The tab bar's chest (owner, 2026-12-31): a game that's added to Wanted falls into it from where it was tapped, and
 * the lid slams shut on it.
 */
export function BarChest() {
  const latest = useChestDrop((s) => s.drop);
  // One from before this bar was on screen has already fallen.
  const [before] = useState(latest?.id);
  const drop = latest?.id === before ? null : latest;
  const screen = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const progress = useSharedValue(1);
  useEffect(() => {
    if (!drop) return;
    progress.set(0);
    progress.set(withTiming(1, { duration: CHEST_OPENING_MS, easing: Easing.linear }));
    const lands = setTimeout(() => feel('thud'), CHEST_OPENING_MS * SHUTS);
    return () => clearTimeout(lands);
  }, [drop, progress]);
  const lid = useDerivedValue(() => lidOpen(progress.get()));
  const chest = useAnimatedStyle(() => ({ transform: slam(progress.get()) }));
  const fromX = drop?.from ? drop.from.x - screen.width / 2 : 0;
  const fromY = drop?.from ? drop.from.y - (screen.height - insets.bottom - MIDDLE) : -220;
  const cover = useAnimatedStyle(() => {
    const p = interpolate(progress.get(), [0.02, 0.54], [0, 1], 'clamp');
    return {
      opacity: interpolate(p, [0, 0.1, 0.97, 1], [0, 1, 1, 0]),
      transform: [
        // Sideways first and down faster and faster, as things fall.
        { translateX: fromX * (1 - p) * (1 - p) },
        { translateY: fromY * (1 - p * p) + 4 * p },
        { scale: interpolate(p, [0, 0.15, 0.7, 1], [0.6, 1, 0.9, 0.6]) },
      ],
    };
  });
  return (
    <View style={{ width: SIZE, height: SIZE }} pointerEvents="none" testID="bar-chest">
      <Animated.View style={[{ width: SIZE, height: SIZE, transformOrigin: '50% 86%' }, chest]}>
        <GoldChest size={SIZE} open={lid}>
          {drop?.coverImageId ? (
            <Animated.View
              style={[
                {
                  position: 'absolute',
                  left: (SIZE - COVER.width) / 2,
                  top: (SIZE - COVER.height) / 2,
                  ...COVER,
                },
                cover,
              ]}
              testID="bar-chest-cover"
            >
              <Image
                source={coverUrl(drop.coverImageId, 'cover_big')}
                style={{ ...COVER, borderRadius: 5 }}
                accessible={false}
              />
            </Animated.View>
          ) : null}
        </GoldChest>
      </Animated.View>
      {drop ? <ChestSparks progress={progress} size={SIZE} /> : null}
    </View>
  );
}
