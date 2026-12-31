import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Dot } from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { useRatingNews } from '@/features/news/useRatingNews';
import { Avatar } from '@/features/profile/Avatar';
import { colors } from '@/theme/tokens';

const SIZE = 46;

/** The user's picture in Home's corner: opens their profile. A guest gets a sign, and the same page. */
export function ProfileButton() {
  const { t } = useTranslation();
  const router = useRouter();
  const auth = useAuth();
  const isNew = useRatingNews(false);
  const label = t('tabs.profile');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={isNew ? t('tabs.somethingNew', { tab: label }) : label}
      onPress={() => router.push('/profile')}
      hitSlop={6}
      className="active:opacity-80"
      testID="home-profile"
    >
      {auth.status === 'signedIn' ? (
        <Avatar
          uid={auth.user.uid}
          profile={auth.profile.status === 'ready' ? auth.profile.profile : undefined}
          size={SIZE}
          className="border-2 border-border"
        />
      ) : (
        <View
          className="items-center justify-center rounded-full border-2 border-border bg-surface"
          style={{ width: SIZE, height: SIZE }}
        >
          <Ionicons name="person-outline" size={22} color={colors['text-secondary']} />
        </View>
      )}
      {isNew ? <Dot className="absolute end-0 top-0" testID="home-profile-new" /> : null}
    </Pressable>
  );
}
