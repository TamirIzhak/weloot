import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';

import { GoldChest } from '@/features/wantlist/GoldChest';

const SIZE = 52;

/** The chest in Home's corner: opens the stash, on Wanted. It stays shut: a game goes in on the message (StashDrop). */
export function StashButton() {
  const { t } = useTranslation();
  const router = useRouter();
  const shut = useSharedValue(0);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('stash.title')}
      onPress={() => router.push({ pathname: '/me/[section]', params: { section: 'wantlist' } })}
      hitSlop={6}
      style={{ width: SIZE, height: SIZE }}
      className="active:opacity-80"
      testID="home-stash"
    >
      <GoldChest size={SIZE} open={shut} />
    </Pressable>
  );
}
