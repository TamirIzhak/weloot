import { type ReactNode } from 'react';
import { I18nManager, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

/** Dragged this far, or flicked this fast (points a second), changes the page. */
const FAR = 80;
const FLICK = 600;
const IN_MS = 200;
/** How much of the drag the page follows when there's nothing on that side. */
const STIFF = 0.2;

/** Which page a finished swipe leads to, or -1. The next one comes from the end side: the left in Hebrew. */
export function swipedTo(
  moved: number,
  speed: number,
  at: number,
  count: number,
  rtl: boolean,
): number {
  'worklet';
  const far = Math.abs(moved) > FAR || (Math.abs(speed) > FLICK && speed * moved > 0);
  if (!far) return -1;
  const to = at + (moved < 0 === rtl ? -1 : 1);
  return to >= 0 && to < count ? to : -1;
}

/**
 * Pages side by side under their tabs: a swipe anywhere on the page changes it (owner, 2026-12-31). The tabs stay, for
 * screen readers and for who doesn't know. Scrolling up and down, and rows that scroll sideways, come first.
 */
export function SwipeBetween<Key extends string>({
  keys,
  value,
  onChange,
  children,
}: {
  /** In the order the tabs are shown. */
  keys: readonly Key[];
  value: Key;
  onChange: (key: Key) => void;
  children: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const calm = useReducedMotion();
  const x = useSharedValue(0);
  const at = keys.indexOf(value);
  const count = keys.length;
  const rtl = I18nManager.isRTL;

  const change = (to: number, side: number) => {
    const key = keys[to];
    if (key === undefined) return;
    onChange(key);
    // The new page comes in from the side it was pulled from.
    x.set(calm ? 0 : (side * width) / 3);
    x.set(withTiming(0, { duration: calm ? 0 : IN_MS }));
  };

  const pan = Gesture.Pan()
    .activeOffsetX([-20, 20])
    .failOffsetY([-14, 14])
    .maxPointers(1)
    .onUpdate((event) => {
      const moved = event.translationX;
      const open = swipedTo(Math.sign(moved) * (FAR + 1), 0, at, count, rtl) >= 0;
      x.set(calm ? 0 : moved * (open ? 1 : STIFF));
    })
    .onEnd((event) => {
      const to = swipedTo(event.translationX, event.velocityX, at, count, rtl);
      if (to >= 0) scheduleOnRN(change, to, event.translationX < 0 ? 1 : -1);
      else x.set(withTiming(0, { duration: IN_MS }));
    })
    .onFinalize((_event, done) => {
      if (!done) x.set(withTiming(0, { duration: IN_MS }));
    });
  const place = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[{ flex: 1 }, place]}>{children}</Animated.View>
    </GestureDetector>
  );
}
