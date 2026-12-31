import { useState } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import {
  cancelAnimation,
  Easing,
  scrollTo,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import type Animated from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { HOP_MS } from '@/components';

/** How far down the list rests while it loads: the chest's place. Pulled this far, letting go refreshes. */
export const PULL_REST = 112;
const PULL_MAX = 165;
/** The list follows the finger at about half its speed. */
const DRAG = 0.55;
export const LID_SHUT_MS = 380;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Pulling a list down from its top (#208). `load` asks for what's new, while the chest hops; then the lid slams shut
 * as `deal` puts other games on screen. Give `gesture` to the list's GestureDetector and `list` to its `ref`; `onScroll`
 * (or another handler that sets `scrollY`) says where it is; wrap it in PullArea.
 */
export function usePull({ load, deal }: { load: () => Promise<unknown>; deal: () => void }) {
  const calm = useReducedMotion();
  const list = useAnimatedRef<Animated.ScrollView>();
  const scrollY = useSharedValue(0);
  /** How far down the list is. */
  const offset = useSharedValue(0);
  /** Where the finger was when the list was at its top; -1 before that. */
  const from = useSharedValue(-1);
  const busy = useSharedValue(false);
  const hop = useSharedValue(0);
  const shut = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
  });
  const [refreshing, setRefreshing] = useState(false);

  const refresh = async () => {
    setRefreshing(true);
    if (!calm) hop.set(withRepeat(withTiming(1, { duration: HOP_MS, easing: Easing.linear }), -1));
    await Promise.all([load().catch(() => undefined), wait(HOP_MS)]);
    cancelAnimation(hop);
    hop.set(0);
    deal();
    shut.set(withTiming(1, { duration: LID_SHUT_MS, easing: Easing.linear }));
    await wait(LID_SHUT_MS);
    offset.set(withTiming(0, { duration: 220 }));
    busy.set(false);
    setRefreshing(false);
  };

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
      }
      const pulled = (event.absoluteY - from.get()) * DRAG;
      if (pulled < 0) {
        from.set(-1);
        offset.set(0);
        return;
      }
      offset.set(Math.min(PULL_MAX, pulled));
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
      offset.set(withTiming(PULL_REST, { duration: 160 }));
      scheduleOnRN(refresh);
    });

  return {
    list,
    scrollY,
    onScroll,
    offset,
    hop,
    shut,
    refreshing,
    gesture: Gesture.Simultaneous(pan, Gesture.Native()),
  };
}

export type Pull = ReturnType<typeof usePull>;
