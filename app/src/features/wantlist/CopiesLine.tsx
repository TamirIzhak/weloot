import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Text } from '@/components';
import { currentLanguage, formatNumber, formatPrice, isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

import type { WantedCopies } from './useWantedCopies';
import type { Want } from './wantlistApi';

/** Under a wanted game: how many copies there are and from what price, or that we'll tell when there's one. */
export function CopiesLine({
  want,
  copies,
  near,
}: {
  want: Want;
  copies: WantedCopies | undefined;
  /** They were counted around the user, not in the whole country. */
  near: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  if (!copies) {
    return (
      <Text variant="caption" tone="muted" testID={`want-none-${want.id}`}>
        {t(near ? 'wantlist.copies.noneNear' : 'wantlist.copies.none')}
      </Text>
    );
  }
  const { count, cheapestAgorot, nearestId } = copies;
  const language = currentLanguage();
  const many = t(near ? 'wantlist.copies.manyNear' : 'wantlist.copies.many', {
    n: formatNumber(count, language),
  });
  const one = t(near ? 'wantlist.copies.oneNear' : 'wantlist.copies.one');
  const price = cheapestAgorot === null ? null : isolate(formatPrice(cheapestAgorot, language));
  const terms =
    price === null
      ? t('wantlist.copies.swap')
      : count > 1
        ? t('wantlist.copies.from', { price })
        : price;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() =>
        count === 1
          ? router.push({ pathname: '/listings/[id]', params: { id: nearestId } })
          : router.push({
              pathname: '/copies/[id]',
              params: {
                id: want.igdbGameId,
                title: want.gameTitle,
                ...(want.platform ? { platform: want.platform } : {}),
                ...(want.exactConsole ? {} : { older: '1' }),
              },
            })
      }
      hitSlop={10}
      className="flex-row items-center gap-1 self-start active:opacity-80"
      testID={`want-copies-${want.id}`}
    >
      <Text tone="accent" className="shrink">
        {count > 1 ? many : one}, {terms}
      </Text>
      <Ionicons
        name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
        size={16}
        color={colors.primary}
      />
    </Pressable>
  );
}
