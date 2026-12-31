import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { CHEST_OPENING_MS, lidOpen, slam } from '@/features/wantlist/ChestOpening';
import { GoldChest } from '@/features/wantlist/GoldChest';
import { useWantlist } from '@/features/wantlist/wantlistApi';

const SIZE = 52;
/** After the small chest on the game's card has closed on it. */
const WAIT_MS = 450;

/** The chest in Home's corner: opens the stash, with Wanted in the tab next to it. Its lid swings open and slams shut when a game is added. */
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
  const lid = useDerivedValue(() => lidOpen(progress.get()));
  const chest = useAnimatedStyle(() => ({ transform: slam(progress.get()) }));

  const image = { position: 'absolute', width: SIZE, height: SIZE } as const;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('profile.games.library')}
      onPress={() => router.push({ pathname: '/me/[section]', params: { section: 'library' } })}
      hitSlop={6}
      style={{ width: SIZE, height: SIZE }}
      className="active:opacity-80"
      testID="home-stash"
    >
      <Animated.View style={[image, { transformOrigin: '50% 86%' }, chest]}>
        <GoldChest size={SIZE} open={lid} />
      </Animated.View>
    </Pressable>
  );
}
