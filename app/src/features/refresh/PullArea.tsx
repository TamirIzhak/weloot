import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';

import { hopping } from '@/components';
import { GoldChest } from '@/features/wantlist/GoldChest';

import { PULL_REST, type Pull } from './usePull';

const SIZE = 60;

/** Around a list with `usePull`: it moves down, and above it the chest opens with the pull, hops and slams shut. */
export function PullArea({ pull, children }: { pull: Omit<Pull, 'list'>; children: ReactNode }) {
  const { t } = useTranslation();
  const { offset, hop, shut, refreshing } = pull;
  const open = useDerivedValue(
    () =>
      interpolate(offset.get(), [PULL_REST * 0.35, PULL_REST], [0, 1], 'clamp') *
      interpolate(shut.get(), [0, 0.5], [1, 0], 'clamp'),
  );
  const list = useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }));
  const place = useAnimatedStyle(() => ({
    opacity: interpolate(offset.get(), [8, PULL_REST * 0.4], [0, 1], 'clamp'),
    transform: [{ translateY: Math.max(0, offset.get() - PULL_REST) / 2 }],
  }));
  const chest = useAnimatedStyle(() => {
    const hit = interpolate(shut.get(), [0.46, 0.6, 1], [0, 1, 0], 'clamp');
    return {
      transform:
        hop.get() > 0
          ? hopping(hop.get())
          : [{ scaleX: 1 + hit * 0.1 }, { scaleY: 1 - hit * 0.16 }],
    };
  });
  return (
    <View className="flex-1 overflow-hidden">
      <Animated.View
        className="absolute inset-x-0 top-0 items-center justify-end pb-2"
        style={[{ height: PULL_REST }, place]}
        pointerEvents="none"
        accessible={refreshing}
        accessibilityRole="progressbar"
        accessibilityLabel={t('common.refreshing')}
        accessibilityLiveRegion="polite"
        importantForAccessibility={refreshing ? 'yes' : 'no-hide-descendants'}
        testID={refreshing ? 'refreshing' : 'pull-chest'}
      >
        <Animated.View
          style={[
            { width: SIZE, height: SIZE, transformOrigin: '50% 86%', direction: 'ltr' },
            chest,
          ]}
        >
          <GoldChest size={SIZE} open={open} />
        </Animated.View>
      </Animated.View>
      <Animated.View style={[{ flex: 1 }, list]}>{children}</Animated.View>
    </View>
  );
}
