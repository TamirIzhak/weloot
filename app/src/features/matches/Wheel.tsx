import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { coverHeight, GameCover, type CoverGame } from '@/features/catalog/GameCovers';
import { feel } from '@/features/feel/feel';

/** Drawn above and below the middle one: two can be seen, the rest are ready to come into view. */
const SIDES = 4;
/** A strong swipe turns the wheel by this many games at most. */
const MOST_AT_ONCE = 12;
/** How far a quick swipe carries on, in seconds at its speed. */
const CARRY = 0.22;
/** How much of the drag the wheel follows past its ends. */
const STIFF = 0.25;
/** Between two games around the wheel, in radians. */
const ANGLE = 0.66;
/** How much of a cover's height a drag moves the wheel by one game. */
const TURN = 0.8;
/** It runs on, then clicks into its place. */
const LOCK = { damping: 17, stiffness: 120, mass: 0.9 };
/** A wheel that comes in new starts this far from its game. */
const SPIN_IN = 1.6;

/** With this many the wheel goes round and round; with fewer the same cover would be in view twice. */
const ROUND_FROM = 5;

/**
 * Where a swipe ends: a few games on at most. Without `count` the wheel goes round, and with it never past the ends.
 */
export function landsOn(from: number, moved: number, count?: number): number {
  'worklet';
  const to = Math.round(from + Math.max(-MOST_AT_ONCE, Math.min(MOST_AT_ONCE, moved)));
  return count === undefined ? to : Math.max(0, Math.min(count - 1, to));
}

/** Which game is at a place on the wheel, however many times it went round. */
export function gameAt(place: number, count: number): number {
  'worklet';
  return ((place % count) + count) % count;
}

/** The place nearest to `from` where that game is, the short way round. */
export function placeOf(index: number, from: number, count: number, round: boolean): number {
  if (!round) return index;
  const on = gameAt(index - from, count);
  return from + (on > count / 2 ? on - count : on);
}

type Flight = {
  /** 0 to 1: the chosen cover crosses to the other wheel. */
  at: SharedValue<number>;
  /** Where to, in pixels to the right. */
  by: number;
};

/**
 * Covers around a wheel that turns up and down and locks on the one in the middle (owner, 2027-01-01). Only those
 * around the middle are drawn, so 1,000 games turn like ten.
 */
export function Wheel({
  games,
  index,
  onIndex,
  onOpen,
  onTurning,
  width,
  height,
  flight,
  spinIn = false,
  label,
  testID,
}: {
  games: readonly CoverGame[];
  index: number;
  /** The wheel locked on another game. */
  onIndex: (index: number) => void;
  /** The one in the middle was pressed. */
  onOpen: () => void;
  /** It's being turned: what's in the middle isn't chosen yet. */
  onTurning: (turning: boolean) => void;
  /** Of a cover. */
  width: number;
  /** Of the wheel. */
  height: number;
  flight: Flight;
  spinIn?: boolean;
  label: string;
  testID: string;
}) {
  const calm = useReducedMotion();
  const count = games.length;
  const round = count >= ROUND_FROM;
  const ends = round ? undefined : count;
  const sides = round ? Math.min(SIDES, Math.floor((count - 1) / 2)) : SIDES;
  const position = useSharedValue(spinIn && !calm ? index + SPIN_IN : index);
  const goal = useSharedValue<number | null>(spinIn && !calm ? null : index);
  const start = useSharedValue(index);
  const held = useSharedValue(false);
  const [middle, setMiddle] = useState(index);
  const [was, setWas] = useState(index);
  if (index !== was) {
    setWas(index);
    // Far away: what's around it has to be there at once.
    const place = placeOf(index, middle, count, round);
    if (Math.abs(middle - place) > sides) setMiddle(place);
  }
  const step = coverHeight(width) * TURN;

  // Chosen elsewhere: a press on a cover, all games, or an offer that was sent.
  useEffect(() => {
    const from = position.get();
    const at = goal.get();
    if (at !== null && (round ? gameAt(at, count) : at) === index) return;
    const place = placeOf(index, Math.round(from), count, round);
    goal.set(place);
    if (calm) {
      position.set(place);
      return;
    }
    // From far away only the last bit turns.
    if (Math.abs(from - place) > SIDES) position.set(place + Math.sign(from - place) * SPIN_IN);
    position.set(withSpring(place, LOCK));
  }, [index, count, round, calm, goal, position]);

  const passed = (at: number, byHand: boolean) => {
    setMiddle(at);
    if (byHand) feel('tick');
  };
  useAnimatedReaction(
    () => landsOn(position.get(), 0, ends),
    (at, before) => {
      if (at !== before) scheduleOnRN(passed, at, held.get() && before !== null);
    },
  );

  const locked = (to: number) => {
    onTurning(false);
    const game = gameAt(to, count);
    if (game !== index) onIndex(game);
  };
  const lock = (to: number, velocity: number) => {
    'worklet';
    goal.set(to);
    const done = (finished?: boolean) => {
      'worklet';
      // Caught again on the way: it isn't there yet.
      if (!finished) return;
      held.set(false);
      scheduleOnRN(locked, to);
    };
    if (calm) {
      position.set(to);
      done(true);
    } else position.set(withSpring(to, { ...LOCK, velocity }, done));
  };
  const pan = Gesture.Pan()
    .activeOffsetY([-8, 8])
    .failOffsetX([-24, 24])
    .maxPointers(1)
    .onBegin(() => {
      // A finger on a turning wheel stops it.
      cancelAnimation(position);
      start.set(position.get());
    })
    .onStart(() => {
      held.set(true);
      scheduleOnRN(onTurning, true);
    })
    .onUpdate((event) => {
      const to = start.get() - event.translationY / step;
      const end = ends === undefined ? to : Math.max(0, Math.min(ends - 1, to));
      position.set(end + (to - end) * STIFF);
    })
    .onEnd((event) => {
      const moved = -(event.translationY + event.velocityY * CARRY) / step;
      lock(landsOn(start.get(), moved, ends), -event.velocityY / step);
    })
    .onFinalize((_event, done) => {
      // Only a touch: back to the nearest, when it was turning.
      if (!done) lock(landsOn(position.get(), 0, ends), 0);
    });

  // The list may have become shorter since.
  const center = round ? middle : Math.min(middle, count - 1);
  const places = Array.from({ length: sides * 2 + 1 }, (_, i) => center - sides + i).filter(
    (place) => round || (place >= 0 && place < count),
  );
  return (
    <GestureDetector gesture={pan}>
      <View
        style={{ flex: 1, height, alignItems: 'center', justifyContent: 'center' }}
        collapsable={false}
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => {
          const to = landsOn(index, nativeEvent.actionName === 'increment' ? 1 : -1, ends);
          if (to !== index) onIndex(gameAt(to, count));
        }}
        testID={testID}
      >
        {places.map((place) => {
          const at = gameAt(place, count);
          const game = games[at];
          if (!game) return null;
          return (
            <Place
              key={game.key}
              at={place}
              position={position}
              radius={step / ANGLE}
              flight={flight}
              chosen={at === index}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={game.gameTitle}
                accessibilityState={{ selected: at === index }}
                onPress={() => (at === index ? onOpen() : onIndex(at))}
                testID={`${testID}-${game.key}`}
              >
                <GameCover game={game} width={width} framed={place === center} />
              </Pressable>
            </Place>
          );
        })}
      </View>
    </GestureDetector>
  );
}

/** One cover on the wheel: it leans back, shrinks and fades as it turns away. */
function Place({
  at,
  position,
  radius,
  flight,
  chosen,
  children,
}: {
  at: number;
  position: SharedValue<number>;
  radius: number;
  flight: Flight;
  chosen: boolean;
  children: ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    const turned = Math.max(-1.5, Math.min(1.5, (at - position.get()) * ANGLE));
    const facing = Math.cos(turned);
    const flown = flight.at.get();
    // It grows a little on the way over, and is gone once it's there.
    const lift = chosen ? 0.12 * Math.sin(Math.PI * flown) : 0;
    return {
      opacity: facing * facing * (chosen ? 1 - Math.max(0, flown - 0.75) * 4 : 1 - flown),
      zIndex: Math.round(facing * 10),
      transform: [
        { perspective: 900 },
        { translateX: chosen ? flown * flight.by : 0 },
        { translateY: radius * Math.sin(turned) },
        { rotateX: `${-turned}rad` },
        { scale: 0.55 + 0.45 * facing + lift },
      ],
    };
  });
  return <Animated.View style={[{ position: 'absolute' }, style]}>{children}</Animated.View>;
}
