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

export const CHEST_OPENING_MS = 1100;
/** Where the lid ends, as a share of the icon's height. */
const SEAM = 0.47;
/** When the lid hits the chest: it turns gold. */
const INSIDE = 0.6;
const SPARKS = [0, 1, 2, 3, 4, 5, 6];

/**
 * How far the lid is open, 0–1: swings open, waits for the game, slams shut and jumps a little.
 */
export function lidOpen(progress: number): number {
  'worklet';
  return interpolate(
    progress,
    [0, 0.18, 0.26, 0.48, 0.55, INSIDE, 0.66, 0.72],
    [0, 1.12, 1, 1, 0.7, 0, 0.12, 0],
    'clamp',
  );
}

/**
 * The lid seen from the front, hinged at the back of the chest. As its front edge rises, its inside shows (`inside`,
 * in units of the lid's height) and its front turns up and away (`front`, a share of its own height).
 */
export function lidFromFront(open: number) {
  'worklet';
  const angle = open * 1.2;
  return { inside: Math.sin(angle) * 1.15, front: Math.max(0.08, Math.cos(angle)) };
}

/** The chest flattens for a moment when the lid hits it. */
export function slam(progress: number) {
  'worklet';
  const hit = interpolate(progress, [INSIDE - 0.02, INSIDE + 0.03, 0.76], [0, 1, 0], 'clamp');
  return [{ scaleX: 1 + hit * 0.1 }, { scaleY: 1 - hit * 0.16 }];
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

/** A game goes into the stash: the lid swings open, the cover drops in, it slams shut and gold, with sparks. Plays once. */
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

  const lidHeight = size * 0.33;
  const lid = useAnimatedStyle(() => {
    const { inside, front } = lidFromFront(lidOpen(progress.get()));
    return { transform: [{ translateY: -inside * lidHeight }, { scaleY: front }] };
  });
  const inside = useAnimatedStyle(() => ({
    height: lidFromFront(lidOpen(progress.get())).inside * lidHeight,
  }));
  const chest = useAnimatedStyle(() => ({ transform: slam(progress.get()) }));
  const cover = useAnimatedStyle(() => {
    const p = interpolate(progress.get(), [0, 0.52], [0, 1], 'clamp');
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
      <Animated.View style={[{ position: 'absolute', top: 0, transformOrigin: '50% 90%' }, chest]}>
        {/* The lid's inside, from the back edge of the box up to the lid's front edge. */}
        <Animated.View
          style={[
            {
              position: 'absolute',
              bottom: size * (1 - SEAM) - 1,
              left: size * 0.1,
              width: size * 0.8,
              borderWidth: 0,
              borderLeftWidth: 2,
              borderRightWidth: 2,
              borderColor: colors.primary,
              backgroundColor: colors.border,
            },
            inside,
          ]}
        />
        <Animated.View style={[{ transformOrigin: '50% 100%' }, lid]}>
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
