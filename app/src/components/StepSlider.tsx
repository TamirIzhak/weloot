import { useRef, useState } from 'react';
import {
  I18nManager,
  View,
  type AccessibilityActionEvent,
  type GestureResponderEvent,
} from 'react-native';

import { cn } from './cn';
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

/** The stop whose block is under a touch `x` points from the track's left edge; Hebrew counts from the right. */
export function stopAt(x: number, width: number, count: number, rtl: boolean): number {
  if (width <= 0) return 0;
  const fraction = Math.min(1, Math.max(0, x / width));
  return Math.min(count - 1, Math.floor((rtl ? 1 - fraction : fraction) * count));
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

  return (
    <View className="gap-1">
      <View className="flex-row items-center justify-between">
        <Text variant="subheading">{label}</Text>
        <Text variant="subheading" tone="accent" testID={testID && `${testID}-value`}>
          {stops[shown]}
        </Text>
      </View>
      <View>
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
          <View pointerEvents="none" className="flex-row items-center gap-1">
            {stops.map((stop, i) => (
              // The last filled block is the handle: taller, so it reads as something to drag.
              <View
                key={stop}
                className={cn(
                  'flex-1 rounded-[5px]',
                  i === shown ? 'h-9' : 'h-6',
                  i <= shown ? 'bg-primary' : 'bg-surface-raised',
                )}
              />
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}
