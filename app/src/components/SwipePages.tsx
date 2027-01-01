import { useEffect, useState, type ReactNode } from 'react';
import { I18nManager, useWindowDimensions, View } from 'react-native';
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

import { swipedTo } from './SwipeBetween';

const TURN = { duration: 240, easing: Easing.out(Easing.cubic) };
/** The other pages are made once the open one is on screen, so they're there before the first swipe. */
const OTHERS_AFTER_MS = 300;
/** How much of the drag the pages follow past the first and the last one. */
const STIFF = 0.2;

/**
 * Pages side by side: the next one is next to the open one and follows the finger with it (owner, 2027-01-01). All stay
 * as they were left. `at` is which page is in view, with fractions on the way: give it to PageTabs too, for its line.
 */
export function SwipePages<Key extends string>({
  keys,
  value,
  onChange,
  at,
  renderPage,
}: {
  /** In the order the tabs are shown. */
  keys: readonly Key[];
  value: Key;
  onChange: (key: Key) => void;
  /** Starts at the open page. */
  at: SharedValue<number>;
  renderPage: (key: Key) => ReactNode;
}) {
  const { width } = useWindowDimensions();
  const calm = useReducedMotion();
  const index = keys.indexOf(value);
  const count = keys.length;
  const rtl = I18nManager.isRTL;
  const [all, setAll] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setAll(true), OTHERS_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  /** Where the pages are going, so a swipe's turn doesn't start over once the page has changed. */
  const goal = useSharedValue(index);
  // A tab was pressed.
  useEffect(() => {
    if (goal.get() === index) return;
    goal.set(index);
    at.set(calm ? index : withTiming(index, TURN));
  }, [at, goal, index, calm]);

  const change = (to: number) => {
    const key = keys[to];
    if (key !== undefined) onChange(key);
  };
  /** In reading order: the next page is on the left in Hebrew. */
  const forward = rtl ? 1 : -1;
  const pan = Gesture.Pan()
    .activeOffsetX([-16, 16])
    .failOffsetY([-14, 14])
    .maxPointers(1)
    .onUpdate((event) => {
      if (calm) return;
      const to = index + (event.translationX * forward) / width;
      const end = Math.min(count - 1, Math.max(0, to));
      at.set(end + (to - end) * STIFF);
    })
    .onEnd((event) => {
      const to = swipedTo(event.translationX, event.velocityX, index, count, rtl);
      if (to < 0) return;
      goal.set(to);
      at.set(calm ? to : withTiming(to, TURN));
      scheduleOnRN(change, to);
    })
    .onFinalize((event, done) => {
      if (!done || swipedTo(event.translationX, event.velocityX, index, count, rtl) < 0)
        at.set(withTiming(index, TURN));
    });
  const strip = useAnimatedStyle(() => ({
    transform: [{ translateX: at.get() * width * forward }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <View style={{ flex: 1, overflow: 'hidden' }} collapsable={false}>
        <Animated.View style={[{ flex: 1, flexDirection: 'row', width: width * count }, strip]}>
          {keys.map((key) => (
            <View
              key={key}
              style={{ width }}
              // Out of view, it's out of a screen reader's way too.
              accessibilityElementsHidden={key !== value}
              importantForAccessibility={key === value ? 'auto' : 'no-hide-descendants'}
            >
              {all || key === value ? renderPage(key) : null}
            </View>
          ))}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
