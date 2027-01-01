import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { PLATFORMS, type Condition, type PlatformKey } from '@weloot/shared';

import { cn, GameIcon, Text } from '@/components';
import { PerfectSign } from '@/features/matches/PerfectSign';
import { isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

import { CardPictures } from '../CardPictures';
import { facts, useListingLabels } from './listingLabels';
import { Terms } from './Terms';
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
  /** All of them, when there's more than one. */
  photoPaths?: string[];
  hasPhotos: boolean;
  condition: Condition;
  isForTrade: boolean;
  isForSale: boolean;
  askingPriceAgorot?: number;
  areaName?: string;
  distanceKm?: number;
  /** Other consoles this copy plays on. */
  playsOn?: PlatformKey[];
  /** The viewer's console, when this copy is for an older one that plays on it. */
  worksOn?: PlatformKey | undefined;
  /** The viewer's game this listing's owner wants (a perfect match). */
  wantsYours?: string;
  /** How many copies of this game this card stands for, when more than one (Home). */
  copies?: number;
  /** Found for the viewer and not opened yet: it has a dot (Home). */
  isNew?: boolean;
  /** Listed within the last day: the picture says so. */
  justListed?: boolean;
};

/**
 * One listing in the adaptive grid (PRD §3.3): the picture, the name, what it goes for, which console and how far. Its
 * condition is on its own page (owner, 2027-01-01). Content adapts to density; every density has the same screen-reader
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
  /** A control on the tile's end side (e.g. the Wanted sign), reachable on its own by screen readers. */
  accessory?: ReactNode;
}) {
  const { t } = useTranslation();
  const { distance, wantsYours, worksOn, perfect, all: label } = useListingLabels(item);

  const cover = (coverWidth: number) => (
    <View className="flex-1 overflow-hidden bg-surface-raised">
      <CardPictures
        item={item}
        width={coverWidth}
        // The Wanted sign is at the end side of the two-per-row picture's foot.
        dots={density === 2 && accessory ? 'start' : 'center'}
        empty={
          <View className="flex-1 items-center justify-center">
            <Ionicons name="game-controller-outline" size={28} color={colors['text-muted']} />
          </View>
        }
      />
    </View>
  );

  /** Which console and how far. The longest name loses its first word ("Series X") so the distance shows whole. */
  const where = (
    <Text variant="caption" tone="secondary" numberOfLines={1} className="shrink">
      {facts([
        PLATFORMS[item.platform].label.replace(/^Xbox (?=Series)/, ''),
        // The list has room for the city too.
        density === 1 || !distance ? item.areaName && isolate(item.areaName) : undefined,
        distance,
      ])}
    </Text>
  );
  const price = <Terms item={item} textClassName="text-[22px]" />;
  /** The owner's own photos: a camera on the picture. Screen readers get the words. */
  const photosSign = item.hasPhotos ? (
    <View className="h-7 w-7 items-center justify-center rounded-[9px] bg-bg">
      <GameIcon name="photos" size={17} />
    </View>
  ) : null;
  /** Small tiles have room for the match only. */
  const signs = (
    <View className="absolute start-1.5 top-1.5 items-start gap-1" pointerEvents="none">
      {perfect ? <PerfectSign id={item.id} /> : null}
      {density === 3 ? null : photosSign}
      {item.justListed && !perfect && density !== 3 ? (
        <View className="rounded-[9px] bg-primary px-2 py-0.5" testID={`just-listed-${item.id}`}>
          <Text variant="caption" className="font-bold text-on-primary">
            {t('listings.tile.justListed')}
          </Text>
        </View>
      ) : null}
    </View>
  );
  /** On the picture where there's no room beside the console's name. */
  const worksSign = worksOn ? (
    <View className="absolute end-1 top-1.5 rounded-[7px] bg-bg/90 px-1.5 py-0.5">
      <Text variant="caption" tone="accent" numberOfLines={1} className="text-[12px]">
        {worksOn}
      </Text>
    </View>
  ) : null;
  // An item slot, as in a game's inventory: one frame around the cover and what it costs.
  const slot = 'overflow-hidden rounded-card border-[3px] border-border bg-surface';

  let content;
  if (density === 1) {
    content = (
      <View className={`${slot} flex-row`} style={{ height: FULL_CARD_HEIGHT }}>
        <View style={{ width: 98 }}>
          {cover(98)}
          {signs}
        </View>
        <View className="flex-1 justify-between px-3 py-2">
          {/* Clear of the sign in the corner. */}
          <View className={cn('gap-0.5', accessory ? 'pe-9' : '')}>
            <Text className="font-medium" numberOfLines={2}>
              {item.gameTitle}
            </Text>
            {where}
            {(worksOn ?? wantsYours) ? (
              <Text variant="caption" tone="accent" numberOfLines={1}>
                {[worksOn, wantsYours].filter(Boolean).join(' · ')}
              </Text>
            ) : null}
          </View>
          {price}
        </View>
      </View>
    );
  } else if (density === 2) {
    content = (
      <View className={slot} style={{ height: (width * 4) / 3 + TILE_INFO_HEIGHT }}>
        {cover(width - 6)}
        {signs}
        {worksSign}
        <View className="px-2 pb-1.5 pt-1">
          <Text variant="caption" className="font-medium" numberOfLines={1}>
            {item.gameTitle}
          </Text>
          {price}
          {where}
        </View>
      </View>
    );
  } else {
    content = (
      <View className={slot} style={{ height: (width * 4) / 3 }}>
        {cover(width - 6)}
        {signs}
        {worksSign}
        <View className="px-1.5 py-0.5">
          {price}
          {(distance ?? item.areaName) ? (
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {distance ?? item.areaName}
            </Text>
          ) : null}
        </View>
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
      {accessory ? (
        // At the cover's foot: its top is where games put their name.
        <View
          className="absolute end-1.5"
          style={density === 2 ? { top: (width * 4) / 3 - 50 } : { top: 6 }}
        >
          {accessory}
        </View>
      ) : null}
    </View>
  );
}
