import { useRef, useState } from 'react';
import {
  I18nManager,
  View,
  type AccessibilityActionEvent,
  type GestureResponderEvent,
} from 'react-native';

import { Text } from './Text';

export type StepSliderProps = {
  label: string;
  /** What each stop says while chosen, first to last (evenly spaced). */
  stops: readonly string[];
  /** The chosen stop. */
  index: number;
  /** Called once, when the finger lifts; dragging only moves the thumb and the text. */
  onChange: (index: number) => void;
  testID?: string;
};

/** The stop nearest to a touch `x` points from the track's left edge; Hebrew counts from the right. */
export function stopAt(x: number, width: number, count: number, rtl: boolean): number {
  if (width <= 0) return 0;
  const fraction = Math.min(1, Math.max(0, x / width));
  return Math.round((rtl ? 1 - fraction : fraction) * (count - 1));
}

/** A bar to drag (or tap) between fixed stops, e.g. a distance. Screen readers step through it. */
export function StepSlider({ label, stops, index, onChange, testID }: StepSliderProps) {
  const [dragged, setDragged] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  /** Page position of the track's left edge, from the touch that started the drag. */
  const left = useRef(0);
  const shown = dragged ?? index;
  const last = stops.length - 1;

  const at = (event: GestureResponderEvent) =>
    stopAt(event.nativeEvent.pageX - left.current, width, stops.length, I18nManager.isRTL);

  const step = (event: AccessibilityActionEvent) => {
    const next = index + (event.nativeEvent.actionName === 'increment' ? 1 : -1);
    if (next >= 0 && next <= last) onChange(next);
  };
  const percent = (i: number) => `${(i / last) * 100}%` as const;

  return (
    <View className="gap-1">
      <View className="flex-row items-center justify-between">
        <Text>{label}</Text>
        <Text className="font-medium" tone="accent" testID={testID && `${testID}-value`}>
          {stops[shown]}
        </Text>
      </View>
      <View className="px-3">
        <View
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={(event) => {
            left.current = event.nativeEvent.pageX - event.nativeEvent.locationX;
            setDragged(at(event));
            return true; // Keeps the page from scrolling during the drag.
          }}
          onResponderMove={(event) => setDragged(at(event))}
          onResponderRelease={(event) => {
            const next = at(event);
            setDragged(null);
            if (next !== index) onChange(next);
          }}
          onResponderTerminationRequest={() => false}
          onResponderTerminate={() => setDragged(null)}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ text: stops[shown] }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={step}
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
          className="h-11 justify-center"
          testID={testID}
        >
          <View pointerEvents="none" className="h-1 rounded-full bg-border">
            <View className="h-1 rounded-full bg-primary" style={{ width: percent(shown) }} />
          </View>
          {stops.map((stop, i) => (
            <View
              key={stop}
              pointerEvents="none"
              className={
                i <= shown
                  ? 'absolute h-2 w-2 rounded-full bg-primary'
                  : 'absolute h-2 w-2 rounded-full bg-border'
              }
              style={{ start: percent(i), marginStart: -4 }}
            />
          ))}
          <View
            pointerEvents="none"
            className="absolute h-6 w-6 rounded-full border-2 border-bg bg-primary"
            style={{ start: percent(shown), marginStart: -12 }}
          />
        </View>
      </View>
    </View>
  );
}
