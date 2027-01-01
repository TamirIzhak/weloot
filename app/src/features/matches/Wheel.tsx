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
import { colors } from '@/theme/tokens';

/** Seen behind the chosen one; the one after them fades in. */
const BEHIND = 3;
/** Drawn: what's seen behind, and two more that are ready to come into view. */
const AFTER = BEHIND + 2;
/** Each one behind is this much smaller, and the gaps close up as much. */
const SHRINK = 0.91;
/** How dark each one behind is, more than the one before it. */
const DIM = 0.07;
/** A strong swipe turns the wheel by this many games at most. */
const MOST_AT_ONCE = 12;
/** How far a quick swipe carries on, in seconds at its speed. */
const CARRY = 0.22;
/** How much of the drag the wheel follows past its ends. */
const STIFF = 0.25;
/** How much of a cover's height a drag brings the next game forward. */
const TURN = 0.5;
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

/** How far up a cover stands when it's this many behind, in gaps. */
const climbs = (behind: number) => {
  'worklet';
  return (1 - SHRINK ** behind) / (1 - SHRINK);
};

/** The gap above the chosen cover, and how far below the middle it stands so that those behind it fit above. */
export function stackOf(height: number, width: number): { gap: number; front: number } {
  const cover = coverHeight(width);
  const gap = Math.max(0, Math.min(cover * 0.7, (height - cover - 32) / climbs(BEHIND)));
  return { gap, front: (gap * climbs(BEHIND)) / 2 };
}

type Flight = {
  /** 0 to 1: the chosen cover crosses to the other wheel. */
  at: SharedValue<number>;
  /** Where to, in pixels to the right. */
  by: number;
};

/**
 * Covers one behind the other, the chosen one in front and the next three coming up from behind it (owner,
 * 2027-01-01). A swipe down brings them forward, and it locks on a game. Only these are drawn, so 1,000 games turn
 * like ten.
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
  const after = round ? Math.min(AFTER, count - 2) : AFTER;
  const { gap, front } = stackOf(height, width);
  const position = useSharedValue(spinIn && !calm ? index - SPIN_IN : index);
  const goal = useSharedValue<number | null>(spinIn && !calm ? null : index);
  const start = useSharedValue(index);
  const held = useSharedValue(false);
  const [middle, setMiddle] = useState(index);
  const [was, setWas] = useState(index);
  if (index !== was) {
    setWas(index);
    // Far away: what's around it has to be there at once.
    const place = placeOf(index, middle, count, round);
    if (place < middle - 1 || place > middle + after) setMiddle(place);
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
    if (Math.abs(from - place) > BEHIND) position.set(place + Math.sign(from - place) * SPIN_IN);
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
      const to = start.get() + event.translationY / step;
      const end = ends === undefined ? to : Math.max(0, Math.min(ends - 1, to));
      position.set(end + (to - end) * STIFF);
    })
    .onEnd((event) => {
      const moved = (event.translationY + event.velocityY * CARRY) / step;
      lock(landsOn(start.get(), moved, ends), event.velocityY / step);
    })
    .onFinalize((_event, done) => {
      // Only a touch: back to the nearest, when it was turning.
      if (!done) lock(landsOn(position.get(), 0, ends), 0);
    });

  // The list may have become shorter since.
  const center = round ? middle : Math.min(middle, count - 1);
  const places = Array.from({ length: after + 2 }, (_, i) => center - 1 + i).filter(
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
              gap={gap}
              front={front}
              height={coverHeight(width)}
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

/** One cover: smaller, higher and darker the further behind it is. Once passed it slides down and is gone. */
function Place({
  at,
  position,
  gap,
  front,
  height,
  flight,
  chosen,
  children,
}: {
  at: number;
  position: SharedValue<number>;
  gap: number;
  front: number;
  height: number;
  flight: Flight;
  chosen: boolean;
  children: ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    const away = at - position.get();
    const behind = Math.max(0, away);
    const passed = Math.max(0, -away);
    const scale = SHRINK ** behind;
    const flown = flight.at.get();
    // It grows a little on the way over, and is gone once it's there.
    const lift = chosen ? 0.12 * Math.sin(Math.PI * flown) : 0;
    const seen = Math.max(0, Math.min(1, BEHIND + 1 - behind, 1 - passed * 1.3));
    return {
      opacity: seen * (chosen ? 1 - Math.max(0, flown - 0.75) * 4 : 1 - flown),
      zIndex: 100 - Math.round(away * 10),
      transform: [
        { translateX: chosen ? flown * flight.by : 0 },
        // By its top edge: that's what shows above the one in front of it.
        {
          translateY:
            front - gap * climbs(behind) - (height * (1 - scale)) / 2 + passed * height * 0.7,
        },
        { scale: scale + passed * 0.06 + lift },
      ],
    };
  });
  const shade = useAnimatedStyle(() => ({
    opacity: Math.max(0, Math.min(0.7, (at - position.get()) * DIM)),
  }));
  return (
    <Animated.View style={[{ position: 'absolute' }, style]}>
      {children}
      <Animated.View
        pointerEvents="none"
        style={[
          { position: 'absolute', inset: 0, borderRadius: 14, backgroundColor: colors.bg },
          shade,
        ]}
      />
    </Animated.View>
  );
}
