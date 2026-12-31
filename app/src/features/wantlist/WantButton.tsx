import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { ActionSheet, cn, Text, WantedIcon } from '@/components';
import { isolate } from '@/i18n';

const STAMP_MS = 260;

/** The poster is stamped: it lands a little larger, and settles. */
function Stamped({ onDone, children }: { onDone: () => void; children: ReactNode }) {
  const scale = useSharedValue(1.6);
  useEffect(() => {
    scale.set(withTiming(1, { duration: STAMP_MS, easing: Easing.out(Easing.back(2)) }));
    const timer = setTimeout(onDone, STAMP_MS);
    return () => clearTimeout(timer);
  }, [scale, onDone]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** Puts a game on the Wanted list (PRD W3) or takes it off, after asking: an outlined poster, or a filled one. A chest opens in its place for a moment as the game goes in. */
export function WantButton({
  wanted,
  title,
  coverImageId,
  onPress,
  labelled = false,
  className,
  testID,
}: {
  wanted: boolean;
  /** The game, for the screen-reader label. */
  title: string;
  /** Drops into the chest when the game is added. */
  coverImageId?: string | undefined;
  onPress: () => void;
  /** Shows words under a larger sign, for the game page. */
  labelled?: boolean;
  className?: string;
  testID?: string;
}) {
  const { t } = useTranslation();
  const calm = useReducedMotion();
  // Only a tap here opens the chest, not a game that was already on or was added on another screen.
  const [tapped, setTapped] = useState(false);
  const [opening, setOpening] = useState(false);
  const [asking, setAsking] = useState(false);
  if (tapped && wanted) {
    setTapped(false);
    setOpening(!calm);
  }
  const done = useCallback(() => setOpening(false), []);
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
        {opening && wanted ? (
          <Stamped onDone={done}>
            <WantedIcon filled size={size} />
          </Stamped>
        ) : (
          <WantedIcon filled={wanted} size={size} />
        )}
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
