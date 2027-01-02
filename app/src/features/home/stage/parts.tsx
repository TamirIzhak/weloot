import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import type { CoverGame } from '@/features/catalog/GameCovers';
import { colors, type ColorToken } from '@/theme/tokens';

import { keys, pop, smooth } from './keys';

/** Above the scene, for the second line of its title. */
export const TITLE_ROOM = 16;
/** The scenes are drawn this tall, and shown smaller, so there's room for the page under them. */
const DRAWN = 420 + TITLE_ROOM;
const SCALE = 0.8;
export const STAGE_HEIGHT = Math.round(DRAWN * SCALE);
/** Around the scenes: drawn wider by as much, so they still fill the width. */
export const STAGE_FRAME = {
  position: 'absolute',
  top: 0,
  height: DRAWN,
  width: `${100 / SCALE}%`,
  start: `${(100 - 100 / SCALE) / 2}%`,
  transformOrigin: 'top',
  transform: [{ scale: SCALE }],
} as const;

/** Seconds since the scene began. Everything in it is drawn from this, so it can stop and go on anywhere. */
export type Clock = SharedValue<number>;

/** A listed game near the viewer, and how far. */
export type NearGame = CoverGame & { distance: string };

export type SceneProps = {
  clock: Clock;
  near: readonly NearGame[];
  listed: readonly CoverGame[];
};

export type Pose = {
  x?: number;
  y?: number;
  rotate?: number;
  rotateY?: number;
  scale?: number;
  scaleX?: number;
  scaleY?: number;
  opacity?: number;
};

/** Something that moves, from the middle of the stage at `top`. By transforms only, so languages don't mirror it. */
export function Layer({
  clock,
  top,
  pose,
  origin,
  children,
}: {
  clock: Clock;
  top: number;
  /** A worklet: where it is at a second. */
  pose: (t: number) => Pose;
  origin?: string;
  children: ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    const {
      x = 0,
      y = 0,
      rotate = 0,
      rotateY = 0,
      scale = 1,
      scaleX = 1,
      scaleY = 1,
      opacity = 1,
    } = pose(clock.get());
    return {
      opacity,
      transform: [
        { translateX: x },
        { translateY: y },
        { rotate: `${rotate}deg` },
        { rotateY: `${rotateY}deg` },
        { scaleX: scale * scaleX },
        { scaleY: scale * scaleY },
      ],
    };
  });
  return (
    <View style={{ position: 'absolute', top, left: 0, right: 0, alignItems: 'center' }}>
      <Animated.View style={[origin ? { transformOrigin: origin } : null, style]}>
        {children}
      </Animated.View>
    </View>
  );
}

const PHONE_WIDTH = 214;
const BEZEL = 7;
export const SCREEN = { width: PHONE_WIDTH - BEZEL * 2, height: 446 };

/** A phone with one of the app's screens: it comes up from below and turns slowly. */
export function Phone({
  clock,
  shot,
  yaw,
  dim,
  children,
}: {
  clock: Clock;
  shot: number;
  /** Degrees it's turned at first; it ends turned the other way. */
  yaw: number;
  /** A worklet: how dark the screen is. */
  dim?: (t: number) => number;
  /** On its screen. */
  children?: ReactNode;
}) {
  const body = useAnimatedStyle(() => {
    const t = clock.get();
    return {
      transform: [
        { perspective: 900 },
        { translateY: keys(t, [0, 0.9], [380, 0], pop) },
        { rotateX: `${keys(t, [0, 1, 6], [38, 6, 2])}deg` },
        { rotateY: `${keys(t, [0, 1, 6], [yaw * 1.5, yaw, -yaw])}deg` },
      ],
    };
  });
  const glare = useAnimatedStyle(() => ({
    transform: [{ translateX: keys(clock.get(), [0.5, 2.7], [-SCREEN.width * 1.4, SCREEN.width]) }],
  }));
  const shade = useAnimatedStyle(() => ({ opacity: dim ? dim(clock.get()) : 0 }));
  return (
    <Animated.View
      style={[
        {
          width: PHONE_WIDTH,
          padding: BEZEL,
          borderRadius: 30,
          backgroundColor: colors['stage-phone'],
          outlineWidth: 2,
          outlineColor: colors.border,
        },
        body,
      ]}
    >
      <View style={{ ...SCREEN, borderRadius: 23, overflow: 'hidden', backgroundColor: colors.bg }}>
        <Image
          source={shot}
          style={{ width: SCREEN.width, height: SCREEN.height }}
          contentFit="cover"
          contentPosition="top"
          accessible={false}
        />
        {children}
        <Animated.View style={[{ position: 'absolute', top: 0, left: 0 }, glare]}>
          <Image
            source={require('../../../../assets/images/home/glare.png') as number}
            style={{ width: 280, height: SCREEN.height }}
            accessible={false}
          />
        </Animated.View>
        {dim ? (
          <Animated.View
            style={[
              { position: 'absolute', inset: 0, backgroundColor: colors['stage-phone'] },
              shade,
            ]}
          />
        ) : null}
      </View>
    </Animated.View>
  );
}

/** A finger's press at `at`, on the phone's screen. */
export function Tap({ clock, at, x, y }: { clock: Clock; at: number; x: number; y: number }) {
  const dot = useAnimatedStyle(() => {
    const t = clock.get();
    return {
      opacity: keys(t, [at, at + 0.25, at + 0.4, at + 0.6], [0, 1, 1, 0]),
      transform: [{ scale: keys(t, [at, at + 0.28, at + 0.6], [2.2, 0.8, 1]) }],
    };
  });
  const ring = useAnimatedStyle(() => {
    const t = clock.get();
    return {
      opacity: keys(t, [at + 0.28, at + 0.3, at + 0.75], [0, 0.8, 0]),
      transform: [{ scale: keys(t, [at + 0.28, at + 0.75], [1, 3.6]) }],
    };
  });
  const round = { position: 'absolute', width: 34, height: 34, borderRadius: 17 } as const;
  return (
    <View style={{ position: 'absolute', top: y - 17, left: 0, right: 0, alignItems: 'center' }}>
      <View style={{ width: 34, height: 34, transform: [{ translateX: x }] }}>
        <Animated.View style={[round, { backgroundColor: colors['text-primary'] }, dot]} />
        <Animated.View
          style={[round, { borderWidth: 3, borderColor: colors['text-primary'] }, ring]}
        />
      </View>
    </View>
  );
}

/** Light turning slowly behind. */
export function Rays({ clock }: { clock: Clock }) {
  return (
    <Layer
      clock={clock}
      top={-270}
      pose={(t) => {
        'worklet';
        return { rotate: t * 7.2, opacity: 0.15 };
      }}
    >
      <Image
        source={require('../../../../assets/images/home/rays.png') as number}
        style={{ width: 1000, height: 1000 }}
        tintColor={colors.primary}
        accessible={false}
      />
    </Layer>
  );
}

const PAPER = ['primary', 'notice', 'console-ps', 'console-nintendo'] as const;

/** Bits of paper flying out at `at`: all around, or with `up` in a fan from below that falls again. */
export function Confetti({
  clock,
  top,
  at,
  count = 18,
  up = false,
}: {
  clock: Clock;
  top: number;
  at: number;
  count?: number;
  up?: boolean;
}) {
  return Array.from({ length: count }, (_, i) => (
    <Bit
      key={i}
      clock={clock}
      top={top}
      at={at}
      angle={up ? ((i + 0.5) / count - 0.5) * Math.PI * 0.9 : (i * 2 * Math.PI) / count}
      far={(up ? 150 : 120) + ((i * 37) % 90)}
      falls={up ? 130 : 0}
      color={PAPER[i % PAPER.length] ?? 'primary'}
    />
  ));
}

function Bit({
  clock,
  top,
  at,
  angle,
  far,
  falls,
  color,
}: {
  clock: Clock;
  top: number;
  at: number;
  angle: number;
  far: number;
  /** How far down it has sunk at the end. */
  falls: number;
  color: ColorToken;
}) {
  return (
    <Layer
      clock={clock}
      top={top}
      pose={(t) => {
        'worklet';
        const lasts = falls > 0 ? 1.5 : 0.95;
        const p = Math.min(1, Math.max(0, (t - at) / lasts));
        const way = keys(t, [at, at + lasts], [0, far], (p) => {
          'worklet';
          return 1 - (1 - p) ** 3;
        });
        return {
          x: Math.sin(angle) * way,
          y: -Math.cos(angle) * way + falls * p * p,
          rotate: way * 2,
          opacity: keys(t, [at, at + 0.06, at + lasts * 0.68, at + lasts], [0, 1, 1, 0], smooth),
        };
      }}
    >
      <View style={{ width: 10, height: 16, backgroundColor: colors[color] }} />
    </Layer>
  );
}
