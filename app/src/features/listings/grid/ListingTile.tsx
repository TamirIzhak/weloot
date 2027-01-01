import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { PLATFORMS, type Condition, type PlatformKey } from '@weloot/shared';

import { CaseStrip, cn, Text } from '@/components';
import { isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

import { CardPictures } from '../CardPictures';
import { facts, useListingLabels } from './listingLabels';
import { Terms } from './Terms';
import {
  CASE_STRIP_HEIGHT,
  FULL_CARD_HEIGHT,
  SIGN_INSET,
  TILE_INFO_HEIGHT,
  type Density,
} from './density';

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
  /** The viewer's game this listing's owner wants (a perfect match). */
  wantsYours?: string;
  /** How many copies of this game this card stands for, when more than one (Home). */
  copies?: number;
  /** Found for the viewer and not opened yet: it has a dot (Home). */
  isNew?: boolean;
};

const BORDER = 3;
const ROW_COVER_WIDTH = 105;
/** Under the picture at 3 per row: the price and the distance. */
const SMALL_INFO_HEIGHT = 50;

/**
 * One listing in the adaptive grid (PRD §3.3): the picture, the name, what it goes for, which console and how far. Its
 * picture has no labels on it, only the Wanted sign and the circles of its photos; condition is on its own page (owner, 2027-01-01). Content adapts to density; every density has the same screen-reader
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
  const { distance, wantsYours, all: label } = useListingLabels(item);

  const cover = (coverWidth: number) => (
    <View className="flex-1 overflow-hidden bg-surface-raised">
      <CardPictures
        item={item}
        width={coverWidth}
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
        distance,
        // The list has room for the city too; a long one gives way.
        density === 1 || !distance ? item.areaName && isolate(item.areaName) : undefined,
      ])}
    </Text>
  );
  const price = <Terms item={item} textClassName="text-[22px]" />;
  // An item slot, as in a game's inventory: one frame around the cover and what it costs.
  const slot = 'overflow-hidden rounded-card border-[3px] border-border bg-surface';

  /** Fixed, so what's at the picture's foot is always as far from it. */
  const infoHeight = density === 2 ? TILE_INFO_HEIGHT - BORDER * 2 : SMALL_INFO_HEIGHT;

  let content;
  if (density === 1) {
    content = (
      <View className={`${slot} flex-row`} style={{ height: FULL_CARD_HEIGHT }}>
        <View style={{ width: ROW_COVER_WIDTH }}>{cover(ROW_COVER_WIDTH)}</View>
        <View className="flex-1 justify-between px-3 py-2">
          {/* Clear of the sign in the corner. */}
          <View className={cn('gap-0.5', accessory ? 'pe-9' : '')}>
            <Text className="font-medium" numberOfLines={2}>
              {item.gameTitle}
            </Text>
            {where}
            {wantsYours ? (
              <Text variant="caption" tone="accent" numberOfLines={1}>
                {wantsYours}
              </Text>
            ) : null}
          </View>
          {/* Under the sign in the corner, as in Home's rows. */}
          <View className="items-end">{price}</View>
        </View>
      </View>
    );
  } else if (density === 2) {
    content = (
      <View className={slot} style={{ height: (width * 4) / 3 + TILE_INFO_HEIGHT }}>
        {cover(width - BORDER * 2)}
        <View className="px-2 pb-1.5 pt-1" style={{ height: infoHeight }}>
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
      <View className={slot} style={{ height: (width * 4) / 3 + CASE_STRIP_HEIGHT }}>
        {/* No room to write the console below, so it's on the case, as on Home's covers (owner, 2027-01-01). */}
        <CaseStrip label={PLATFORMS[item.platform].label} />
        {cover(width - BORDER * 2)}
        <View className="px-1.5 py-0.5" style={{ height: infoHeight }}>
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
        // At the picture's foot, as its top is where games put their name. In a row, in the row's corner.
        <View
          // The frame's line and SIGN_INSET.
          className="absolute end-[9px]"
          style={
            density === 1
              ? { top: BORDER + SIGN_INSET }
              : { bottom: BORDER + infoHeight + SIGN_INSET }
          }
          testID={`want-place-${item.id}`}
        >
          {accessory}
        </View>
      ) : null}
    </View>
  );
}
