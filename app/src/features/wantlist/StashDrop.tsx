import { Image } from 'expo-image';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { coverUrl } from '@/features/catalog/igdbImages';
import { feel } from '@/features/feel/feel';

import { CHEST_OPENING_MS, lidOpen, SHUTS, slam } from './chestMotion';
import { ChestSparks } from './ChestSparks';
import { GoldChest } from './GoldChest';

const SIZE = 92;

/**
 * A game goes into the stash (#242), on the message that says so, where the tab bar's chest (BarChest) isn't on screen: the gold chest swings open, the cover drops in, and
 * the lid slams shut on it, with sparks. Plays once.
 */
export function StashDrop({ coverImageId }: { coverImageId: string | undefined }) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.set(withTiming(1, { duration: CHEST_OPENING_MS, easing: Easing.linear }));
    const lands = setTimeout(() => feel('thud'), CHEST_OPENING_MS * SHUTS);
    return () => clearTimeout(lands);
  }, [progress]);
  const lid = useDerivedValue(() => lidOpen(progress.get()));
  const chest = useAnimatedStyle(() => ({ transform: slam(progress.get()) }));
  const cover = useAnimatedStyle(() => {
    const p = interpolate(progress.get(), [0.12, 0.54], [0, 1], 'clamp');
    return {
      opacity: interpolate(p, [0, 0.2, 0.97, 1], [0, 1, 1, 0]),
      transform: [
        { translateY: interpolate(p, [0, 0.4, 1], [-58, -50, 16]) },
        { scale: interpolate(p, [0, 0.4, 1], [0.8, 1, 0.7]) },
      ],
    };
  });
  return (
    <View style={{ width: SIZE, height: SIZE }} pointerEvents="none" testID="stash-drop">
      <Animated.View style={[{ width: SIZE, height: SIZE, transformOrigin: '50% 86%' }, chest]}>
        <GoldChest size={SIZE} open={lid}>
          {coverImageId ? (
            <Animated.View
              style={[
                { position: 'absolute', left: SIZE / 2 - 21, top: 8, width: 42, height: 56 },
                cover,
              ]}
            >
              <Image
                source={coverUrl(coverImageId, 'cover_big')}
                style={{ width: 42, height: 56, borderRadius: 5 }}
                accessible={false}
              />
            </Animated.View>
          ) : null}
        </GoldChest>
      </Animated.View>
      <ChestSparks progress={progress} size={SIZE} />
    </View>
  );
}
