import { useEffect } from 'react';
import { I18nManager, Pressable, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { GameCover, type CoverGame } from '@/features/catalog/GameCovers';

/** Drawn on each side of the chosen one: as far as one swipe goes, and one more to come into view. */
const SIDES = 5;
const MOST_AT_ONCE = 4;
/** How far a quick swipe carries on, in seconds at its speed. */
const CARRY = 0.18;
const GAP = 14;
const STIFF = 0.25;
const SMALL = 0.8;
const PALE = 0.45;
const SETTLE = { duration: 260, easing: Easing.out(Easing.cubic) };

/** Where a swipe ends: a few games on at most, and never past the ends. */
export function landsOn(index: number, moved: number, count: number): number {
  'worklet';
  const steps = Math.max(-MOST_AT_ONCE, Math.min(MOST_AT_ONCE, Math.round(moved)));
  return Math.max(0, Math.min(count - 1, index + steps));
}

type Flight = {
  /** 0 to 1: the chosen cover crosses to the other side. */
  at: SharedValue<number>;
  /** Where to, in pixels down. */
  by: number;
};

/**
 * Covers to swipe through, the chosen one in the middle and bigger. Only those around it are drawn, so 1,000 games move
 * like ten.
 */
export function Carousel({
  games,
  index,
  onIndex,
  onOpen,
  width,
  height,
  flight,
  label,
  testID,
}: {
  games: readonly CoverGame[];
  index: number;
  onIndex: (index: number) => void;
  /** The chosen one was pressed. */
  onOpen: (() => void) | undefined;
  width: number;
  height: number;
  flight: Flight;
  label: string;
  testID: string;
}) {
  const calm = useReducedMotion();
  const position = useSharedValue(index);
  const goal = useSharedValue(index);
  const count = games.length;
  const step = width * 0.9 + GAP;
  /** In reading order: the next one is on the left in Hebrew. */
  const forward = I18nManager.isRTL ? 1 : -1;

  useEffect(() => {
    if (goal.get() === index) return;
    goal.set(index);
    position.set(calm ? index : withTiming(index, SETTLE));
  }, [index, calm, goal, position]);

  const pan = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .failOffsetY([-16, 16])
    .maxPointers(1)
    .onUpdate((event) => {
      const to = index + (event.translationX * forward) / step;
      const end = Math.max(0, Math.min(count - 1, to));
      position.set(end + (to - end) * STIFF);
    })
    .onEnd((event) => {
      const moved = ((event.translationX + event.velocityX * CARRY) * forward) / step;
      const to = landsOn(index, moved, count);
      goal.set(to);
      position.set(calm ? to : withTiming(to, SETTLE));
      if (to !== index) scheduleOnRN(onIndex, to);
    })
    .onFinalize((_event, done) => {
      if (!done) position.set(withTiming(index, SETTLE));
    });

  const from = Math.max(0, index - SIDES);
  return (
    <GestureDetector gesture={pan}>
      <View
        style={{ height, width: '100%', alignItems: 'center' }}
        collapsable={false}
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => {
          const to = landsOn(index, nativeEvent.actionName === 'increment' ? 1 : -1, count);
          if (to !== index) onIndex(to);
        }}
        testID={testID}
      >
        {games.slice(from, index + SIDES + 1).map((game, i) => (
          <Place
            key={game.key}
            at={from + i}
            position={position}
            step={step * -forward}
            flight={flight}
            chosen={from + i === index}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={game.gameTitle}
              accessibilityState={{ selected: from + i === index }}
              onPress={() => (from + i === index ? onOpen?.() : onIndex(from + i))}
              testID={`${testID}-${game.key}`}
            >
              <GameCover game={game} width={width} framed={from + i === index} />
            </Pressable>
          </Place>
        ))}
      </View>
    </GestureDetector>
  );
}

function Place({
  at,
  position,
  step,
  flight,
  chosen,
  children,
}: {
  at: number;
  position: SharedValue<number>;
  step: number;
  flight: Flight;
  chosen: boolean;
  children: React.ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    const away = at - position.get();
    const near = Math.max(0, 1 - Math.abs(away));
    const flown = flight.at.get();
    return {
      opacity:
        (PALE + (1 - PALE) * near) * (chosen ? 1 - Math.max(0, flown - 0.7) / 0.3 : 1 - flown),
      transform: [
        { translateX: away * step },
        { translateY: chosen ? flown * flight.by : 0 },
        { scale: SMALL + (1 - SMALL) * near },
      ],
    };
  });
  return (
    <Animated.View style={[{ position: 'absolute', top: 0 }, style]}>{children}</Animated.View>
  );
}
