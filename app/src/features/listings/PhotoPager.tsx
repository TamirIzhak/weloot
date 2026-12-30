import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { cn } from '@/components';

/** A swipe has begun, or is not one, after this many points. Less than a list needs, so the picture gets it first. */
const START = 6;
const NEVER = 100_000;
/** This share of the width, or a flick this fast (points a second), turns the page. */
const TURN = 0.3;
const FLICK = 500;

/** Which picture a finished swipe ends on. `moved` and `speed` are positive towards the next one. */
export function pageAfter(
  index: number,
  count: number,
  moved: number,
  speed: number,
  width: number,
) {
  'worklet';
  const turn =
    moved > width * TURN || speed > FLICK ? 1 : moved < -width * TURN || speed < -FLICK ? -1 : 0;
  return Math.min(count - 1, Math.max(0, index + turn));
}

/**
 * A listing's pictures, one at a time, swiped sideways, with a circle for each. Past the first and the last one the
 * swipe goes to the list around it. Pictures load when they're about to be seen: most people never swipe a card's.
 */
export function PhotoPager({
  count,
  width,
  height = '100%',
  renderPicture,
  dots = 'center',
  large = false,
  locked = false,
  start = 0,
  onIndex,
  testID,
}: {
  count: number;
  width: number;
  /** Defaults to the space there is. */
  height?: number | '100%';
  renderPicture: (index: number) => ReactNode;
  /** Where the circles go along the picture's foot: clear of what else is there. */
  dots?: 'start' | 'center' | 'end';
  large?: boolean;
  /** Holds the picture in place, e.g. while it's zoomed. */
  locked?: boolean;
  start?: number;
  onIndex?: (index: number) => void;
  testID?: string;
}) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState(start);
  const [touched, setTouched] = useState(false);
  const index = Math.min(chosen, count - 1);
  const drag = useSharedValue(0);
  const page = useSharedValue(start);
  // Pictures run in reading order: the next one is on the left in Hebrew.
  const next = I18nManager.isRTL ? 1 : -1;

  const go = (to: number) => {
    setChosen(to);
    onIndex?.(to);
  };
  const strip = useAnimatedStyle(() => ({
    transform: [{ translateX: page.get() * width * next + drag.get() }],
  }));

  if (count <= 1) {
    return (
      <View style={{ width, height }} testID={testID}>
        {renderPicture(0)}
      </View>
    );
  }

  // Only a swipe that has somewhere to go is ours.
  const toLeft = next < 0 ? index < count - 1 : index > 0;
  const toRight = next < 0 ? index > 0 : index < count - 1;
  // All four are always set: the handler keeps the last value of one that's left out.
  const pan = Gesture.Pan()
    .activeOffsetX([toLeft ? -START : -NEVER, toRight ? START : NEVER])
    .failOffsetX([toLeft ? -NEVER : -START, toRight ? NEVER : START])
    .enabled(!locked)
    .maxPointers(1)
    .failOffsetY([-12, 12])
    .onStart(() => {
      scheduleOnRN(setTouched, true);
    })
    .onUpdate((event) => {
      const past = event.translationX < 0 ? !toLeft : !toRight;
      drag.set(past ? 0 : event.translationX);
    })
    .onEnd((event) => {
      const to = pageAfter(index, count, event.translationX * next, event.velocityX * next, width);
      page.set(withTiming(to, { duration: 200 }));
      drag.set(withTiming(0, { duration: 200 }));
      if (to !== index) scheduleOnRN(go, to);
    });

  const jump = (to: number) => {
    if (to < 0 || to >= count) return;
    setTouched(true);
    page.set(to);
    go(to);
  };
  return (
    <View
      style={{ width, height, overflow: 'hidden' }}
      // On a card the whole card is one thing to a screen reader.
      accessible={large}
      accessibilityRole="adjustable"
      accessibilityValue={{ text: t('listings.detail.photoLabel', { n: index + 1, total: count }) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) =>
        jump(index + (event.nativeEvent.actionName === 'increment' ? 1 : -1))
      }
      testID={testID}
    >
      <GestureDetector gesture={pan}>
        <Animated.View style={[{ flexDirection: 'row', width: width * count, height }, strip]}>
          {Array.from({ length: count }, (_, i) => (
            <View key={i} style={{ width, height }}>
              {i === index || (touched && Math.abs(i - index) <= 1) ? renderPicture(i) : null}
            </View>
          ))}
        </Animated.View>
      </GestureDetector>
      <View
        pointerEvents="none"
        className={cn(
          'absolute flex-row items-center rounded-full bg-bg/80',
          large ? 'bottom-3 gap-2 px-3 py-2' : 'bottom-1.5 gap-[3px] px-1.5 py-1',
          dots === 'center' ? 'self-center' : dots === 'start' ? 'start-1' : 'end-1',
        )}
        testID="photo-dots"
      >
        {Array.from({ length: count }, (_, i) => (
          <View
            key={i}
            className={cn(
              'rounded-full',
              large ? 'h-2 w-2' : 'h-[5px] w-[5px]',
              i === index ? 'bg-primary' : 'bg-text-secondary/50',
            )}
          />
        ))}
      </View>
    </View>
  );
}
