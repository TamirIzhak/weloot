import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { Text } from '@/components';
import { CHEST_OPENING_MS, lidFromFront, lidOpen, slam } from '@/features/wantlist/ChestOpening';
import { useWantlist } from '@/features/wantlist/wantlistApi';
import { currentLanguage, formatNumber } from '@/i18n';

const LID = require('../../../assets/images/chest-lid.png') as number;
const BODY = require('../../../assets/images/chest-body.png') as number;
const SIZE = 52;
const LID_HEIGHT = SIZE * 0.31;
/** After the game's own small chest has closed on it. */
const WAIT_MS = 450;

/** The stash in Home's corner: how many games are in it. Its lid swings open and slams shut when one goes in. */
export function StashButton({ uid }: { uid: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const calm = useReducedMotion();
  const wants = useWantlist(uid);
  const count = wants.status === 'ready' ? wants.items.length : null;
  const [seen, setSeen] = useState<number | null>(null);
  const [openings, setOpenings] = useState(0);
  if (count !== null && count !== seen) {
    setSeen(count);
    if (seen !== null && count > seen) setOpenings(openings + 1);
  }

  const progress = useSharedValue(1);
  useEffect(() => {
    if (openings === 0 || calm) return;
    progress.set(0);
    progress.set(
      withDelay(WAIT_MS, withTiming(1, { duration: CHEST_OPENING_MS, easing: Easing.linear })),
    );
  }, [openings, calm, progress]);
  const lid = useAnimatedStyle(() => {
    const { inside, front } = lidFromFront(lidOpen(progress.get()));
    return { transform: [{ translateY: -inside * LID_HEIGHT }, { scaleY: front }] };
  });
  const inside = useAnimatedStyle(() => ({
    height: SIZE * 0.08 + lidFromFront(lidOpen(progress.get())).inside * LID_HEIGHT,
  }));
  const chest = useAnimatedStyle(() => ({ transform: slam(progress.get()) }));
  const number = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(progress.get(), [0.6, 0.75, 1], [1, 1.5, 1], 'clamp') }],
  }));

  const image = { position: 'absolute', width: SIZE, height: SIZE } as const;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('home.stashLabel', {
        total: formatNumber(count ?? 0, currentLanguage()),
      })}
      onPress={() => router.push({ pathname: '/me/[section]', params: { section: 'wantlist' } })}
      hitSlop={6}
      // The number stays on the right in both languages: the chest's lock and lid stay in view.
      style={{ width: SIZE, height: SIZE, direction: 'ltr' }}
      className="active:opacity-80"
      testID="home-wantlist"
    >
      <Animated.View style={[image, { transformOrigin: '50% 86%' }, chest]}>
        {/* The dark inside: under the lid, and all of the lid's inside when it stands open behind the box. */}
        <Animated.View
          className="border-x-2 border-border bg-on-primary"
          style={[
            { position: 'absolute', left: SIZE * 0.13, bottom: SIZE * 0.46, width: SIZE * 0.74 },
            inside,
          ]}
        />
        <Animated.View style={[image, { transformOrigin: '50% 47%' }, lid]}>
          <Image source={LID} style={{ width: SIZE, height: SIZE }} accessible={false} />
        </Animated.View>
        <Image source={BODY} style={image} accessible={false} />
      </Animated.View>
      {count ? (
        <Animated.View style={[{ position: 'absolute', bottom: 0, right: -4 }, number]}>
          <View className="h-[18px] min-w-[18px] items-center justify-center rounded-chip bg-text-primary px-[3px]">
            <Text
              variant="subheading"
              className="text-[17px] leading-[18px] text-on-primary"
              testID="stash-count"
            >
              {formatNumber(count, currentLanguage())}
            </Text>
          </View>
        </Animated.View>
      ) : null}
    </Pressable>
  );
}
