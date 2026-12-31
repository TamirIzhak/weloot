import { useState } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import {
  Easing,
  scrollTo,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import type Animated from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { feel } from '@/features/feel/feel';

/** How far down the list rests while it loads: the chest's place. Pulled this far, letting go refreshes. */
export const PULL_REST = 92;
const PULL_MAX = 140;
/** Back up by this much, and the next time it's far enough is felt again. */
const REARM = 24;
/** The list follows the finger at about half its speed. */
const DRAG = 0.55;
export const LID_SHUT_MS = 170;
export const SETTLE_MS = 120;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Pulling a list down from its top (#208). `load` asks for what's new, while the chest stands open; then the lid shuts
 * as `deal` puts other games on screen. Give `gesture` to the list's GestureDetector and `list` to its `ref`; `onScroll`
 * (or another handler that sets `scrollY`) says where it is; wrap it in PullArea.
 */
export function usePull({ load, deal }: { load: () => Promise<unknown>; deal: () => void }) {
  const list = useAnimatedRef<Animated.ScrollView>();
  const scrollY = useSharedValue(0);
  /** How far down the list is. */
  const offset = useSharedValue(0);
  /** Where the finger was when the list was at its top; -1 before that. */
  const from = useSharedValue(-1);
  const busy = useSharedValue(false);
  /** The finger was told that letting go now refreshes. */
  const told = useSharedValue(false);
  const shut = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
  });
  const [refreshing, setRefreshing] = useState(false);

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([load().catch(() => undefined), wait(SETTLE_MS)]);
    deal();
    shut.set(withTiming(1, { duration: LID_SHUT_MS, easing: Easing.in(Easing.quad) }));
    await wait(LID_SHUT_MS);
    offset.set(withTiming(0, { duration: 180 }));
    busy.set(false);
    setRefreshing(false);
  };

  const farEnough = () => feel('tick');

  const pan = Gesture.Pan()
    .activeOffsetY([-10_000, 10])
    .failOffsetX([-16, 16])
    .maxPointers(1)
    .onUpdate((event) => {
      if (busy.get()) return;
      if (from.get() < 0) {
        if (scrollY.get() > 0) return;
        from.set(event.absoluteY);
        shut.set(0);
        told.set(false);
      }
      const pulled = (event.absoluteY - from.get()) * DRAG;
      if (pulled < 0) {
        from.set(-1);
        offset.set(0);
        return;
      }
      offset.set(Math.min(PULL_MAX, pulled));
      if (pulled >= PULL_REST && !told.get()) {
        told.set(true);
        scheduleOnRN(farEnough);
      } else if (pulled < PULL_REST - REARM) told.set(false);
      // Going back up closes the lid before it scrolls.
      if (scrollY.get() > 0) scrollTo(list, 0, 0, false);
    })
    .onFinalize(() => {
      from.set(-1);
      if (busy.get()) return;
      if (offset.get() < PULL_REST) {
        offset.set(withTiming(0, { duration: 200 }));
        return;
      }
      busy.set(true);
      offset.set(withTiming(PULL_REST, { duration: SETTLE_MS }));
      scheduleOnRN(refresh);
    });

  return {
    list,
    scrollY,
    onScroll,
    offset,
    shut,
    refreshing,
    gesture: Gesture.Simultaneous(pan, Gesture.Native()),
  };
}

export type Pull = ReturnType<typeof usePull>;
