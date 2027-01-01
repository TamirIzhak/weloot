import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { wantKey } from '@weloot/shared';

import { Card, Text } from '@/components';
import { GameCoverList } from '@/features/catalog/GameCovers';
import { colors } from '@/theme/tokens';

import type { Listing } from './useListing';

/** Game page (#173): the games the owner wants for this one, and whether other offers are welcome. */
export function SwapForCard({ listing }: { listing: Listing }) {
  const { t } = useTranslation();
  if (!listing.isForTrade) return null;
  if (listing.swapFor.length === 0) {
    return (
      <View className="flex-row items-center gap-2" testID="listing-open-to-offers">
        <Ionicons name="chatbubbles-outline" size={18} color={colors['text-secondary']} />
        <Text tone="secondary">{t('listings.swapFor.open')}</Text>
      </View>
    );
  }
  return (
    <Card className="gap-3 p-4" testID="listing-swap-for">
      <Text variant="label" tone="secondary">
        {t('listings.swapFor.wants')}
      </Text>
      <GameCoverList
        games={listing.swapFor.map((wish) => ({
          key: wantKey(wish.igdbGameId, wish.platform),
          ...wish,
        }))}
      />
      <Text variant="caption" tone="secondary">
        {t(listing.openToOffers ? 'listings.swapFor.alsoOpen' : 'listings.swapFor.only')}
      </Text>
    </Card>
  );
}
