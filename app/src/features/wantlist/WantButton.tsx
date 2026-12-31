import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { ActionSheet, cn, Text, WantedIcon } from '@/components';
import { isolate } from '@/i18n';

/** Puts a game on the Wanted list (PRD W3) or takes it off, after asking: an outlined poster, or a filled one. It jumps once when the game goes on. */
export function WantButton({
  wanted,
  title,
  onPress,
  labelled = false,
  className,
  testID,
}: {
  wanted: boolean;
  /** The game, for the screen-reader label. */
  title: string;
  onPress: () => void;
  /** Shows words under a larger sign, for the game page. */
  labelled?: boolean;
  className?: string;
  testID?: string;
}) {
  const { t } = useTranslation();
  const calm = useReducedMotion();
  // Only a tap here moves the sign, not a game that was already on or was added on another screen.
  const [tapped, setTapped] = useState(false);
  const [added, setAdded] = useState(0);
  const [asking, setAsking] = useState(false);
  if (tapped && wanted) {
    setTapped(false);
    setAdded(added + 1);
  }
  const scale = useSharedValue(1);
  useEffect(() => {
    if (added === 0 || calm) return;
    scale.set(withSequence(withTiming(1.35, { duration: 90 }), withTiming(1, { duration: 140 })));
  }, [added, calm, scale]);
  const jump = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const size = labelled ? 38 : 26;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(wanted ? 'wantlist.remove' : 'wantlist.add', { title })}
        accessibilityState={{ selected: wanted }}
        onPress={() => {
          if (wanted) {
            setAsking(true);
            return;
          }
          setTapped(true);
          onPress();
        }}
        hitSlop={8}
        className={cn(
          'items-center justify-center active:opacity-80',
          labelled ? 'min-w-16' : 'h-9 w-9 rounded-[10px] bg-bg/85',
          className,
        )}
        testID={testID}
      >
        <Animated.View style={jump}>
          <WantedIcon filled={wanted} size={size} />
        </Animated.View>
        {labelled ? (
          <Text variant="subheading" tone="accent" className="text-[19px] leading-[20px]">
            {t(wanted ? 'wantlist.wanted' : 'wantlist.want')}
          </Text>
        ) : null}
      </Pressable>
      {asking ? (
        <ActionSheet
          sheet={{
            title: t('wantlist.removeAsk', { title: isolate(title) }),
            body: t('wantlist.removeHint'),
            actions: [
              {
                label: t('wantlist.removeYes'),
                icon: 'trash-outline',
                danger: true,
                onPress,
                testID: 'want-remove-confirm',
              },
            ],
          }}
          onClose={() => setAsking(false)}
        />
      ) : null}
    </>
  );
}
