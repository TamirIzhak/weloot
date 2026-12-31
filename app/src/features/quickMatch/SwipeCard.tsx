import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useImperativeHandle, useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { PLATFORMS, type QuickMatchCard } from '@weloot/shared';

import { ChestIcon, cn, GameIcon, mediumIcon, Text, WantedIcon } from '@/components';
import { coverUrl } from '@/features/catalog/igdbImages';
import { feel } from '@/features/feel/feel';
import { isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

export type Answer = 'want' | 'have' | 'skip';
export type SwipeHandle = { fly: (answer: Answer) => void };

/** Dragged this far, or flicked this fast (points a second), is an answer. */
const FAR = 90;
const FLICK = 700;
const FLY_MS = 240;

/** The answer a finished swipe gives: right is yes and left is no, in every language. */
export function swiped(moved: number, speed: number): Answer | null {
  'worklet';
  if (moved > FAR || (speed > FLICK && moved > 0)) return 'want';
  if (moved < -FAR || (speed < -FLICK && moved < 0)) return 'skip';
  return null;
}

/** Why this game is shown, in words. */
export function useWhy() {
  const { t } = useTranslation();
  return ({ reason, offered, wanted, platform }: QuickMatchCard) => {
    switch (reason.kind) {
      case 'offered':
        return offered === 1
          ? t('quickMatch.why.offeredOne')
          : t('quickMatch.why.offered', { people: offered });
      case 'wanted':
        return wanted === 1
          ? t('quickMatch.why.wantedOne')
          : t('quickMatch.why.wanted', { people: wanted });
      case 'like':
        return t('quickMatch.why.like', { title: isolate(reason.title) });
      case 'known':
        return t('quickMatch.why.known', { console: isolate(PLATFORMS[platform].label) });
    }
  };
}

/** Yes is the poster that marks a wanted game everywhere, a game I have goes to the chest, and no is an X. */
export function AnswerSign({ answer, size }: { answer: Answer; size: number }) {
  if (answer === 'want') return <WantedIcon filled size={size} />;
  if (answer === 'have') return <ChestIcon filled size={size} />;
  return <Ionicons name="close" size={size} color={colors['text-primary']} />;
}

function Face({ card }: { card: QuickMatchCard }) {
  const why = useWhy();
  return (
    <>
      <Text variant="subheading" tone="accent" className="text-center">
        {why(card)}
      </Text>
      <View className="min-h-0 w-full flex-1 overflow-hidden rounded-[14px] bg-surface-raised">
        {card.coverImageId ? (
          <Image
            source={coverUrl(card.coverImageId, 'cover_big')}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
            contentPosition="top"
          />
        ) : (
          <View className="flex-1 items-center justify-center">
            <GameIcon name={mediumIcon(card.platform)} size={64} color={colors['text-muted']} />
          </View>
        )}
      </View>
      <View className="items-center gap-0.5">
        <Text variant="heading" className="text-center" numberOfLines={2}>
          {isolate(card.title)}
        </Text>
        <Text variant="caption" tone="secondary">
          {PLATFORMS[card.platform].label}
        </Text>
      </View>
    </>
  );
}

const STAMPS = [
  { answer: 'want', rotate: '-12deg' },
  { answer: 'skip', rotate: '12deg' },
] as const;

const FACE =
  'absolute inset-0 items-center gap-3 rounded-[24px] border-[3px] border-border bg-surface p-3.5';

/** The next card, peeking out from under the first one. */
export function UnderCard({ card }: { card: QuickMatchCard }) {
  return (
    <View
      className={FACE}
      style={{ opacity: 0.6, transform: [{ scale: 0.95 }, { translateY: 14 }] }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Face card={card} />
    </View>
  );
}

/** A game to answer about: dragged aside, or sent off by the buttons under it (`ref.fly`). */
export function SwipeCard({
  card,
  onAnswer,
  ref,
}: {
  card: QuickMatchCard;
  onAnswer: (answer: Answer) => void;
  ref?: Ref<SwipeHandle>;
}) {
  const { width, height } = useWindowDimensions();
  const calm = useReducedMotion();
  const why = useWhy();
  const [gone, setGone] = useState(false);
  const x = useSharedValue(0);
  const y = useSharedValue(0);

  const fly = (answer: Answer) => {
    if (gone) return;
    setGone(true);
    const duration = calm ? 0 : FLY_MS;
    if (answer === 'have') y.set(withTiming(-height, { duration }));
    else x.set(withTiming((answer === 'want' ? 1.4 : -1.4) * width, { duration }));
    setTimeout(() => onAnswer(answer), duration);
  };
  const swipedOff = (answer: Answer) => {
    feel('tick');
    fly(answer);
  };
  useImperativeHandle(ref, () => ({ fly }));

  const pan = Gesture.Pan()
    .activeOffsetX([-8, 8])
    .failOffsetY([-16, 16])
    .maxPointers(1)
    .enabled(!gone)
    .onUpdate((event) => {
      x.set(event.translationX);
    })
    .onEnd((event) => {
      const answer = swiped(event.translationX, event.velocityX);
      if (answer) scheduleOnRN(swipedOff, answer);
      else x.set(withTiming(0, { duration: 200 }));
    });

  const place = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.get() },
      { translateY: y.get() },
      { rotate: `${Math.max(-18, Math.min(18, x.get() / 18))}deg` },
    ],
  }));
  const yes = useAnimatedStyle(() => ({
    opacity: interpolate(x.get(), [0, FAR], [0, 1], 'clamp'),
  }));
  const no = useAnimatedStyle(() => ({
    opacity: interpolate(x.get(), [-FAR, 0], [1, 0], 'clamp'),
  }));
  // On the side the card is dragged away from, which is the same in both languages.
  const left = I18nManager.isRTL ? { end: 18 } : { start: 18 };
  const right = I18nManager.isRTL ? { start: 18 } : { end: 18 };

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        style={[{ position: 'absolute', top: 0, bottom: 0, start: 0, end: 0 }, place]}
        accessible
        accessibilityLabel={`${card.title}, ${PLATFORMS[card.platform].label}. ${why(card)}`}
        testID={`quick-card-${card.igdbGameId}`}
      >
        <View className={FACE}>
          <Face card={card} />
        </View>
        {STAMPS.map(({ answer, rotate }) => (
          <Animated.View
            key={answer}
            pointerEvents="none"
            style={[
              { position: 'absolute', top: '34%', transform: [{ rotate }] },
              answer === 'want' ? left : right,
              answer === 'want' ? yes : no,
            ]}
          >
            <View
              className={cn(
                'h-28 w-28 items-center justify-center rounded-full border-4 bg-bg/85',
                answer === 'want' ? 'border-primary' : 'border-text-primary',
              )}
            >
              <AnswerSign answer={answer} size={68} />
            </View>
          </Animated.View>
        ))}
      </Animated.View>
    </GestureDetector>
  );
}
