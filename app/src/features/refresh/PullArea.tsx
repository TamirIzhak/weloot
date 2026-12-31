import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';

import { GoldChest } from '@/features/wantlist/GoldChest';

import { PULL_REST, type Pull } from './usePull';

const SIZE = 60;
const CHEST_PLACE = {
  position: 'absolute',
  top: 0,
  start: 0,
  end: 0,
  height: PULL_REST,
  alignItems: 'center',
  justifyContent: 'flex-end',
  paddingBottom: 8,
} as const;

/** Around a list with `usePull`: it moves down, and above it the chest opens with the pull and shuts when it's done. */
export function PullArea({ pull, children }: { pull: Omit<Pull, 'list'>; children: ReactNode }) {
  const { t } = useTranslation();
  const { offset, shut, refreshing } = pull;
  const open = useDerivedValue(
    () =>
      interpolate(offset.get(), [PULL_REST * 0.35, PULL_REST * 0.9], [0, 1], 'clamp') *
      (1 - shut.get()),
  );
  const list = useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }));
  // Comes in just above the list's edge, so it never shows through the list; pulled further, it lags behind.
  const place = useAnimatedStyle(() => {
    const past = offset.get() - PULL_REST;
    return {
      opacity: offset.get() > 0 ? 1 : 0,
      transform: [{ translateY: past < 0 ? past : past / 2 }],
    };
  });
  return (
    <View className="flex-1 overflow-hidden">
      <Animated.View
        style={[CHEST_PLACE, place]}
        pointerEvents="none"
        accessible={refreshing}
        accessibilityRole="progressbar"
        accessibilityLabel={t('common.refreshing')}
        accessibilityLiveRegion="polite"
        importantForAccessibility={refreshing ? 'yes' : 'no-hide-descendants'}
        testID={refreshing ? 'refreshing' : 'pull-chest'}
      >
        <View style={{ width: SIZE, height: SIZE, direction: 'ltr' }}>
          <GoldChest size={SIZE} open={open} />
        </View>
      </Animated.View>
      <Animated.View style={[{ flex: 1 }, list]}>{children}</Animated.View>
    </View>
  );
}
