import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { View, type HostInstance } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Text } from '@/components';

import type { NameStage } from './nameStage';

export const NameStageContext = createContext<NameStage | null>(null);

const PX_PER_SECOND = 32;
const HOLD_MS = 600;
const BACK_MS = 400;

/**
 * A game's name on one line. When it doesn't fit it ends in "…", and scrolls through once when the stage picks it
 * (one name at a time on the whole screen). Names are in English, so they always scroll leftwards.
 */
export function ScrollingName({ children }: { children: string }) {
  const stage = useContext(NameStageContext);
  const box = useRef<HostInstance>(null);
  const [boxWidth, setBoxWidth] = useState(0);
  const [textWidth, setTextWidth] = useState(0);
  const [playing, setPlaying] = useState(false);
  const x = useSharedValue(0);
  const extra = boxWidth > 0 ? Math.ceil(textWidth - boxWidth) : 0;

  useEffect(() => {
    if (!stage || extra <= 1) return;
    const run = (extra / PX_PER_SECOND) * 1000;
    return stage.add({
      where: (found) => box.current?.measureInWindow((left, top, width) => found(left, top, width)),
      play: () => {
        setPlaying(true);
        x.set(0);
        x.set(
          withSequence(
            withDelay(HOLD_MS, withTiming(-extra, { duration: run, easing: Easing.linear })),
            withDelay(HOLD_MS, withTiming(0, { duration: BACK_MS })),
          ),
        );
        return HOLD_MS * 2 + run + BACK_MS;
      },
      stop: () => setPlaying(false),
    });
  }, [stage, extra, x]);

  const moving = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  return (
    <View
      ref={box}
      collapsable={false}
      className="overflow-hidden"
      onLayout={(e) => setBoxWidth(e.nativeEvent.layout.width)}
    >
      <Text
        variant="caption"
        className="font-medium"
        numberOfLines={1}
        style={playing ? { opacity: 0 } : undefined}
      >
        {children}
      </Text>
      {/* The whole name on a line of its own: measured, and shown while it scrolls. */}
      <View
        className="absolute inset-0"
        style={{ direction: 'ltr', opacity: playing ? 1 : 0 }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
      >
        <Animated.View style={[{ width: 1200, alignItems: 'flex-start' }, moving]}>
          <Text
            variant="caption"
            className="font-medium"
            onLayout={(e) => setTextWidth(e.nativeEvent.layout.width)}
          >
            {children}
          </Text>
        </Animated.View>
      </View>
    </View>
  );
}
