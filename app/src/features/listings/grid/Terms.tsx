import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { GameIcon, Sign, SwapIcon, Text } from '@/components';

import { useListingLabels } from './listingLabels';
import type { ListingTileData } from './ListingTile';

/**
 * What a game goes for, the same on every card (owner, 2027-01-01): one sign, always first, then the price. The sign
 * is the two cards when it can be swapped (gold with the W for a perfect match), else the price tag. Only without a
 * price a word says it's a swap.
 */
export function Terms({
  item,
  textClassName = 'text-[21px]',
  perfectSign = false,
}: {
  item: ListingTileData;
  textClassName?: string;
  /** A perfect match has its own sign here. Off where the picture shows it. */
  perfectSign?: boolean;
}) {
  const { t } = useTranslation();
  const { amount, perfect } = useListingLabels(item);
  return (
    <View className="shrink-0 flex-row items-center gap-1" testID={`terms-${item.id}`}>
      {perfect && perfectSign ? (
        <SwapIcon size={22} />
      ) : item.isForTrade ? (
        <GameIcon name="trade" size={20} />
      ) : (
        <Sign name="price" size={20} />
      )}
      <Text variant="subheading" tone="accent" numberOfLines={1} className={textClassName}>
        {amount ?? t('listings.form.forTrade')}
      </Text>
    </View>
  );
}
