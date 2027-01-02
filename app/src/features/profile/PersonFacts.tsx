import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { UserProfile } from '@weloot/shared';

import { Dot, Text } from '@/components';
import { currentLanguage, formatNumber } from '@/i18n';

/** Someone's name and trust signals (PRD W9), the same on one's own profile and on anyone's page. */
export function PersonFacts({
  profile,
  newRating = false,
}: {
  profile: UserProfile;
  newRating?: boolean;
}) {
  const { t } = useTranslation();
  const language = currentLanguage();
  const memberSince = new Intl.DateTimeFormat(language === 'he' ? 'he-IL' : 'en-GB', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(profile.createdAt.toMillis()));
  return (
    <>
      <View className="items-center gap-1">
        <Text variant="heading">{profile.username}</Text>
        <Text variant="caption" tone="muted">
          {t('profile.memberSince', { date: memberSince })}
        </Text>
      </View>
      <View className="flex-row gap-6">
        <View className="items-center">
          {newRating ? (
            <Dot className="absolute -end-2.5 -top-1" testID="profile-new-rating" />
          ) : null}
          <Text variant="subheading" testID="profile-rating">
            {profile.ratingCount > 0 ? `★ ${formatNumber(profile.ratingAvg, language)}` : '—'}
          </Text>
          <Text variant="caption" tone="muted">
            {profile.ratingCount > 0
              ? t('profile.rating', { n: formatNumber(profile.ratingCount, language) })
              : t('profile.noRatings')}
          </Text>
        </View>
        <View className="items-center">
          <Text variant="subheading" testID="profile-trades">
            {formatNumber(profile.completedTrades, language)}
          </Text>
          <Text variant="caption" tone="muted">
            {t('profile.trades')}
          </Text>
        </View>
      </View>
    </>
  );
}
