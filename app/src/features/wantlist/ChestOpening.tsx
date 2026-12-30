import { Image } from 'expo-image';
import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { ChestIcon } from '@/components';
import { coverUrl } from '@/features/catalog/igdbImages';
import { colors } from '@/theme/tokens';

export const CHEST_OPENING_MS = 900;
/** Where the lid ends, as a share of the icon's height. */
const SEAM = 0.47;
/** When the game is inside: the chest turns gold and closes. */
const INSIDE = 0.6;
const SPARKS = [0, 1, 2, 3, 4, 5, 6];

/** How far the lid is up, 0–1, over the opening. */
export function lidLift(progress: number): number {
  'worklet';
  return interpolate(progress, [0, 0.22, INSIDE, 0.8], [0, 1, 1, 0], 'clamp');
}

/** One half of the small chest: the empty one, then the gold one. */
function Half({
  progress,
  size,
  top,
  children,
}: {
  progress: SharedValue<number>;
  size: number;
  top: boolean;
  children: (filled: boolean) => ReactNode;
}) {
  const empty = useAnimatedStyle(() => ({ opacity: progress.get() < INSIDE ? 1 : 0 }));
  const full = useAnimatedStyle(() => ({ opacity: progress.get() < INSIDE ? 0 : 1 }));
  const seam = size * SEAM;
  return (
    <View style={{ width: size, height: top ? seam : size - seam, overflow: 'hidden' }}>
      {[false, true].map((filled) => (
        <Animated.View
          key={String(filled)}
          style={[
            { position: 'absolute', top: top ? 0 : -seam, width: size, height: size },
            filled ? full : empty,
          ]}
        >
          {children(filled)}
        </Animated.View>
      ))}
    </View>
  );
}

function Spark({ progress, index }: { progress: SharedValue<number>; index: number }) {
  const angle = Math.PI * (1 + (index + 0.5) / SPARKS.length);
  const reach = 24 + (index % 3) * 10;
  const style = useAnimatedStyle(() => {
    const p = interpolate(progress.get(), [INSIDE, 1], [0, 1], 'clamp');
    return {
      opacity: p === 0 ? 0 : interpolate(p, [0, 0.6, 1], [1, 1, 0]),
      transform: [
        { translateX: Math.cos(angle) * reach * p },
        { translateY: Math.sin(angle) * reach * p + 12 * p * p },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        { position: 'absolute', width: 5, height: 5, backgroundColor: colors.primary },
        style,
      ]}
    />
  );
}

/** A game goes into the stash: the chest opens, the cover drops in, it closes gold, with sparks. Plays once. */
export function ChestOpening({
  size,
  coverImageId,
  onDone,
}: {
  size: number;
  coverImageId: string | undefined;
  onDone: () => void;
}) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.set(withTiming(1, { duration: CHEST_OPENING_MS, easing: Easing.linear }));
    const timer = setTimeout(onDone, CHEST_OPENING_MS);
    return () => clearTimeout(timer);
  }, [progress, onDone]);

  const lid = useAnimatedStyle(() => {
    const up = lidLift(progress.get());
    return { transform: [{ translateY: -up * size * 0.16 }, { rotate: `${-14 * up}deg` }] };
  });
  // Lands with a small squash.
  const chest = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(progress.get(), [0.78, 0.86, 1], [1, 1.2, 1], 'clamp') }],
  }));
  const cover = useAnimatedStyle(() => {
    const p = interpolate(progress.get(), [0, INSIDE], [0, 1], 'clamp');
    return {
      opacity: interpolate(p, [0, 0.3, 0.95, 1], [0, 1, 1, 0]),
      transform: [
        { translateY: interpolate(p, [0, 0.35, 1], [-52, -48, 0]) },
        { scale: interpolate(p, [0, 0.35, 1], [0.6, 1, 0.3]) },
      ],
    };
  });
  const icon = (filled: boolean) => <ChestIcon filled={filled} size={size} />;

  return (
    <View
      style={{ width: size, height: size }}
      className="items-center justify-center"
      pointerEvents="none"
      testID="chest-opening"
    >
      <Animated.View style={[{ position: 'absolute', top: 0 }, chest]}>
        <Animated.View style={[{ transformOrigin: '0% 100%' }, lid]}>
          <Half progress={progress} size={size} top>
            {icon}
          </Half>
        </Animated.View>
        <Half progress={progress} size={size} top={false}>
          {icon}
        </Half>
      </Animated.View>
      <Animated.View
        style={[{ position: 'absolute', width: 30, height: 40 }, cover]}
        className="overflow-hidden rounded-[6px] bg-primary"
      >
        {coverImageId ? (
          <Image
            source={coverUrl(coverImageId, 'cover_big')}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
            accessible={false}
          />
        ) : null}
      </Animated.View>
      {SPARKS.map((i) => (
        <Spark key={i} progress={progress} index={i} />
      ))}
    </View>
  );
}
