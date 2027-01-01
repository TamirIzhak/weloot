import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { cn } from './cn';

// What a screen looks like while it loads (owner, 2027-01-01): the shapes of what's coming, softly pulsing together, so
// it never looks stuck and nothing jumps when it's there. Only ever while something really loads (PRD §1.2).

/** Still easy to see on the dark background: fainter looks like an empty screen (owner, 2027-01-01). */
export const FAINTEST = 0.6;

/** One shape in a placeholder. */
export const Block = ({ className }: { className?: string }) => (
  <View className={cn('rounded-[8px] bg-border', className)} />
);

/** Pulses what's in it as one, and says "Loading" to screen readers. */
export function Loading({
  children,
  className,
  testID,
}: {
  children: ReactNode;
  className?: string | undefined;
  testID?: string | undefined;
}) {
  const { t } = useTranslation();
  const still = useReducedMotion();
  const opacity = useSharedValue(FAINTEST);
  useEffect(() => {
    if (still) return;
    opacity.set(withRepeat(withTiming(1, { duration: 700 }), -1, true));
    return () => cancelAnimation(opacity);
  }, [opacity, still]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('common.loading')}
      testID={testID}
    >
      {/* The layout is the inner view's: classes on an animated one don't all take. */}
      <Animated.View style={style}>
        <View className={className}>{children}</View>
      </Animated.View>
    </View>
  );
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** A list: a cover or a person's picture, and two lines. */
export function LoadingRows({
  rows = 6,
  picture = 'cover',
  className,
  testID,
}: {
  rows?: number;
  picture?: 'cover' | 'person' | 'none';
  className?: string;
  testID?: string;
}) {
  return (
    <Loading className={cn('gap-4', className)} testID={testID}>
      {range(rows).map((i) => (
        <View key={i} className="flex-row items-center gap-3">
          {picture === 'none' ? null : (
            <Block
              className={
                picture === 'cover' ? 'h-[88px] w-16 rounded-[10px]' : 'h-12 w-12 rounded-full'
              }
            />
          )}
          <View className="flex-1 gap-2.5">
            <Block className="h-4 w-3/5" />
            <Block className="h-3 w-2/5" />
          </View>
        </View>
      ))}
    </Loading>
  );
}

/** A game's page: its picture, name, price and details. */
export const LoadingGame = ({ testID }: { testID?: string }) => (
  <Loading className="gap-5" testID={testID}>
    <Block className="h-[340px] w-full rounded-none" />
    <View className="gap-4 px-4">
      <Block className="h-7 w-3/4" />
      <Block className="h-6 w-1/3" />
      <Block className="h-4 w-1/2" />
      <Block className="h-20 w-full rounded-card" />
      <Block className="h-20 w-full rounded-card" />
    </View>
  </Loading>
);

/** A swap: a game on each side, and a button. */
export const LoadingSwap = ({ testID }: { testID?: string }) => (
  <Loading className="gap-5 px-4 py-4" testID={testID}>
    <View className="flex-row gap-4">
      <Block className="h-[210px] flex-1 rounded-card" />
      <Block className="h-[210px] flex-1 rounded-card" />
    </View>
    <Block className="h-4 w-1/2 self-center" />
    <Block className="h-12 w-full rounded-button" />
  </Loading>
);

/** One big card, as in Quick Match. */
export const LoadingCard = ({ testID }: { testID?: string }) => (
  <Loading className="items-center gap-5 px-4 py-4" testID={testID}>
    <Block className="h-[400px] w-full rounded-card" />
    <View className="flex-row gap-4">
      <Block className="h-14 w-14 rounded-full" />
      <Block className="h-14 w-14 rounded-full" />
      <Block className="h-14 w-14 rounded-full" />
    </View>
  </Loading>
);

const BUBBLES = [
  'h-10 w-1/2 self-start',
  'h-16 w-3/5 self-end',
  'h-10 w-2/5 self-start',
  'h-10 w-1/3 self-end',
  'h-20 w-3/5 self-start',
];

/** A chat's messages. */
export const LoadingChat = ({ testID }: { testID?: string }) => (
  <Loading className="gap-3 px-4 py-4" testID={testID}>
    {BUBBLES.map((shape) => (
      <Block key={shape} className={cn('rounded-card', shape)} />
    ))}
  </Loading>
);

/** A form, or settings: a label and a field, again and again. */
export const LoadingForm = ({ testID }: { testID?: string }) => (
  <Loading className="gap-6 px-4 py-4" testID={testID}>
    {range(5).map((i) => (
      <View key={i} className="gap-2.5">
        <Block className="h-4 w-1/3" />
        <Block className="h-12 w-full rounded-button" />
      </View>
    ))}
  </Loading>
);

/** A person's page. */
export const LoadingPerson = ({ testID }: { testID?: string }) => (
  <Loading className="items-center gap-4 px-4 py-6" testID={testID}>
    <Block className="h-24 w-24 rounded-full" />
    <Block className="h-6 w-2/5" />
    <Block className="h-20 w-full rounded-card" />
    <Block className="h-14 w-full rounded-card" />
    <Block className="h-14 w-full rounded-card" />
    <Block className="h-14 w-full rounded-card" />
  </Loading>
);
