import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { PLATFORMS, type Condition, type PlatformKey } from '@weloot/shared';

import { ConsoleName, GameIcon, Text, type GameIconName } from '@/components';
import { coverUrl } from '@/features/catalog/igdbImages';
import { currentLanguage, formatNumber, formatPrice } from '@/i18n';
import { colors } from '@/theme/tokens';

import { useThumbUrl } from '../usePhotoUrls';
import { FULL_CARD_HEIGHT, TILE_INFO_HEIGHT, type Density } from './density';

/** What a listing tile shows (from the listings search index, #18, or Firestore). */
export type ListingTileData = {
  id: string;
  igdbGameId: number;
  gameTitle: string;
  platform: PlatformKey;
  coverImageId?: string;
  /** The owner's first photo, when the listing has photos (shown instead of the cover). */
  photoPath?: string;
  hasPhotos: boolean;
  condition: Condition;
  isForTrade: boolean;
  isForSale: boolean;
  askingPriceAgorot?: number;
  areaName?: string;
  distanceKm?: number;
  /** The viewer's game this listing's owner wants (a perfect match). */
  wantsYours?: string;
};

/** Price, "Trade", or both ("Trade · ₪150"). */
function useOfferLabel(item: ListingTileData): string {
  const { t } = useTranslation();
  const language = currentLanguage();
  return [
    item.isForTrade ? t('listings.form.forTrade') : null,
    item.isForSale && item.askingPriceAgorot !== undefined
      ? formatPrice(item.askingPriceAgorot, language)
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

function Fact({ icon, text }: { icon: GameIconName; text: string }) {
  return (
    <View className="flex-row items-center gap-1.5">
      <GameIcon name={icon} size={15} color={colors['text-secondary']} />
      <Text variant="caption" tone="secondary" numberOfLines={1} className="shrink">
        {text}
      </Text>
    </View>
  );
}

/**
 * One listing in the adaptive grid (PRD §3.3). Content adapts to density; every density has the same screen-reader
 * label (title, platform, condition, offer, distance).
 */
export function ListingTile({
  item,
  density,
  width,
  onPress,
  accessory,
}: {
  item: ListingTileData;
  density: Density;
  width: number;
  onPress?: (item: ListingTileData) => void;
  /** A control on the tile's top-end corner (e.g. the stash chest), reachable on its own by screen readers. */
  accessory?: ReactNode;
}) {
  const { t } = useTranslation();
  const language = currentLanguage();
  const offer = useOfferLabel(item);
  const distance =
    item.distanceKm !== undefined
      ? t('listings.tile.distance', {
          km: formatNumber(Math.max(1, Math.round(item.distanceKm)), language),
        })
      : undefined;
  const wantsYours = item.wantsYours
    ? t('listings.tile.wantsYours', { title: item.wantsYours })
    : undefined;
  const label = [
    item.gameTitle,
    PLATFORMS[item.platform].label,
    t(`listings.condition.${item.condition}`),
    offer,
    wantsYours,
    item.hasPhotos ? t('listings.photos.badge') : null,
    [item.areaName, distance].filter(Boolean).join(', ') || null,
  ]
    .filter(Boolean)
    .join(', ');

  const photo = useThumbUrl(item.photoPath);
  const image = photo ?? (item.coverImageId ? coverUrl(item.coverImageId, 'cover_big') : undefined);
  const cover = (
    <View className="flex-1 overflow-hidden bg-surface-raised">
      {image ? (
        <Image
          source={image}
          style={{ width: '100%', height: '100%' }}
          contentFit="cover"
          recyclingKey={item.id}
        />
      ) : (
        <View className="flex-1 items-center justify-center">
          <Ionicons name="game-controller-outline" size={28} color={colors['text-muted']} />
        </View>
      )}
    </View>
  );

  const platform = <ConsoleName label={PLATFORMS[item.platform].label} className="shrink" />;
  // Narrow slots: the price always shows whole, and the longest name loses its first word ("Series X|S").
  const shortPlatform = (
    <ConsoleName
      label={PLATFORMS[item.platform].label.replace(/^Xbox (?=Series)/, '')}
      className="shrink"
    />
  );
  const amount =
    item.isForSale && item.askingPriceAgorot !== undefined
      ? formatPrice(item.askingPriceAgorot, language)
      : undefined;
  // For sale and for trade: the price and the swap sign. For trade only: the sign and the word.
  const price = (
    <View className="shrink-0 flex-row items-center gap-1">
      {item.isForTrade && !amount ? <GameIcon name="trade" size={17} /> : null}
      <Text variant="subheading" tone="accent" numberOfLines={1} className="text-[22px]">
        {amount ?? t('listings.form.forTrade')}
      </Text>
      {item.isForTrade && amount ? <GameIcon name="trade" size={17} /> : null}
    </View>
  );
  const facts = wantsYours ? (
    <Text variant="caption" tone="accent" className="font-medium" numberOfLines={2}>
      {wantsYours}
    </Text>
  ) : (
    <>
      <Fact icon={item.condition} text={t(`listings.condition.${item.condition}`)} />
      {distance ? <Fact icon="distance" text={distance} /> : null}
    </>
  );
  /** The owner's own photos: a camera on the picture. Screen readers get the words. */
  const photosSign = item.hasPhotos ? (
    <View className="absolute start-1.5 top-1.5 h-7 w-7 items-center justify-center rounded-[9px] bg-bg">
      <GameIcon name="photos" size={17} />
    </View>
  ) : null;
  // An item slot, as in a game's inventory: one frame around the cover and what it costs.
  const slot = 'overflow-hidden rounded-card border-[3px] border-border bg-surface';

  let content;
  if (density === 1) {
    content = (
      <View className={`${slot} flex-row`} style={{ height: FULL_CARD_HEIGHT }}>
        <View style={{ width: 98 }}>
          {cover}
          {photosSign}
        </View>
        <View className="flex-1 justify-between px-3 py-2">
          <View className="gap-0.5">
            <Text className="font-medium" numberOfLines={2}>
              {item.gameTitle}
            </Text>
            {facts}
            {item.areaName ? (
              <Text variant="caption" tone="muted" numberOfLines={1}>
                {item.areaName}
              </Text>
            ) : null}
          </View>
          <View className="flex-row items-center justify-between gap-2">
            {price}
            {platform}
          </View>
        </View>
      </View>
    );
  } else if (density === 2) {
    content = (
      <View className={slot} style={{ height: (width * 4) / 3 + TILE_INFO_HEIGHT }}>
        {cover}
        {photosSign}
        <View className="px-2 pb-1.5 pt-1">
          <Text variant="caption" className="font-medium" numberOfLines={1}>
            {item.gameTitle}
          </Text>
          <View className="flex-row items-center justify-between gap-1.5">
            {price}
            {shortPlatform}
          </View>
          {facts}
        </View>
      </View>
    );
  } else {
    content = (
      <View className={slot} style={{ height: (width * 4) / 3 }}>
        {cover}
        <View className="px-1.5 py-0.5">{price}</View>
      </View>
    );
  }

  return (
    <View style={{ width }}>
      <Pressable
        accessible
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress ? () => onPress(item) : undefined}
        disabled={!onPress}
        testID={`listing-tile-${item.id}`}
      >
        {content}
      </Pressable>
      {accessory ? <View className="absolute end-1.5 top-1.5">{accessory}</View> : null}
    </View>
  );
}
