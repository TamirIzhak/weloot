import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { colors } from '@/theme/tokens';

import { SHUTS } from './chestMotion';

const SPARKS = [0, 1, 2, 3, 4, 5, 6];

function Spark({
  progress,
  index,
  size,
}: {
  progress: SharedValue<number>;
  index: number;
  size: number;
}) {
  const angle = Math.PI * (1 + (index + 0.5) / SPARKS.length);
  const reach = 46 + (index % 3) * 14;
  const style = useAnimatedStyle(() => {
    const p = interpolate(progress.get(), [SHUTS, 1], [0, 1], 'clamp');
    return {
      opacity: p === 0 ? 0 : interpolate(p, [0, 0.6, 1], [1, 1, 0]),
      transform: [
        { translateX: Math.cos(angle) * reach * p },
        { translateY: Math.sin(angle) * reach * p + 16 * p * p },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: size / 2 - 3,
          top: size * 0.45,
          width: 6,
          height: 6,
          backgroundColor: colors.primary,
        },
        style,
      ]}
    />
  );
}

/** Fly out of a chest of this size as its lid shuts. */
export function ChestSparks({ progress, size }: { progress: SharedValue<number>; size: number }) {
  return (
    <>
      {SPARKS.map((i) => (
        <Spark key={i} progress={progress} index={i} size={size} />
      ))}
    </>
  );
}
