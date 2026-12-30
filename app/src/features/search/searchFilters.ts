import {
  distanceKm,
  findCity,
  shekelsToAgorot,
  type Condition,
  type GenreKey,
  type LanguageCode,
  type ListingFilters,
  type ListingRecord,
  type PlatformKey,
} from '@weloot/shared';

import type { ListingTileData } from '@/features/listings/grid/ListingTile';

/** What the Search tab's filter panel holds (prices as typed, in whole shekels). */
export type SearchFilterState = {
  platform?: PlatformKey;
  genre?: GenreKey;
  /** Only games on the user's want list. */
  wanted?: boolean;
  /** Only games of people who want one of the user's. */
  swappable?: boolean;
  /** Only listings with real photos. */
  withPhotos?: boolean;
  /** Unset = nearest first. */
  sort?: 'new' | 'price';
  mode?: 'trade' | 'sale';
  conditions: Condition[];
  minShekels: string;
  maxShekels: string;
  /** Unset = the user's search radius (Settings, default 25 km). */
  radiusKm?: number | null;
};

export const EMPTY_FILTERS: SearchFilterState = { conditions: [], minShekels: '', maxShekels: '' };

/** Whole shekels from a price field, or undefined when it's empty or not a number. */
export function parseShekels(text: string): number | undefined {
  const digits = text.replace(/[^\d]/g, '');
  if (digits === '') return undefined;
  return Number.parseInt(digits, 10);
}

/** How many filters are set (the badge on the Filters button). */
export function activeFilterCount(state: SearchFilterState): number {
  return [
    state.platform !== undefined,
    state.genre !== undefined,
    state.wanted === true,
    state.swappable === true,
    state.withPhotos === true,
    state.sort !== undefined,
    state.mode !== undefined,
    state.conditions.length > 0,
    parseShekels(state.minShekels) !== undefined || parseShekels(state.maxShekels) !== undefined,
    state.radiusKm !== undefined,
  ].filter(Boolean).length;
}

/** The index filters for a panel state. A reversed price range is read the right way round. */
export function toListingFilters(
  state: SearchFilterState,
  excludeUserIds: readonly string[],
  wantedGameIds: readonly number[] = [],
  swapPartnerIds: readonly string[] = [],
): ListingFilters {
  const min = parseShekels(state.minShekels);
  const max = parseShekels(state.maxShekels);
  const [low, high] = min !== undefined && max !== undefined && min > max ? [max, min] : [min, max];
  return {
    ...(state.platform ? { platform: state.platform } : {}),
    ...(state.genre ? { genre: state.genre } : {}),
    ...(state.wanted && wantedGameIds.length > 0
      ? { gameIds: [...new Set(wantedGameIds)].sort((a, b) => a - b) }
      : {}),
    ...(state.swappable && swapPartnerIds.length > 0 ? { swapWithUserIds: swapPartnerIds } : {}),
    ...(state.withPhotos ? { withPhotos: true } : {}),
    ...(state.mode ? { mode: state.mode } : {}),
    ...(state.conditions.length > 0 ? { conditions: [...state.conditions].sort() } : {}),
    // Cheapest first only makes sense for listings with a price.
    ...(low !== undefined || state.sort === 'price'
      ? { minPriceAgorot: shekelsToAgorot(low ?? 0) }
      : {}),
    ...(high !== undefined ? { maxPriceAgorot: shekelsToAgorot(high) } : {}),
    ...(excludeUserIds.length > 0 ? { excludeUserIds: [...excludeUserIds].sort() } : {}),
  };
}

/**
 * A search hit as a grid tile: the area named in the reader's language when it's a known locality, and the distance
 * from the browsing location when there is one.
 */
export function toTile(
  record: ListingRecord,
  from: { lat: number; lng: number } | null,
  language: LanguageCode,
): ListingTileData {
  const city = record.cityId ? findCity(record.cityId) : undefined;
  return {
    id: record.objectID,
    igdbGameId: record.igdbGameId,
    gameTitle: record.gameTitle,
    platform: record.platform,
    ...(record.coverImageId ? { coverImageId: record.coverImageId } : {}),
    ...(record.photoPath ? { photoPath: record.photoPath } : {}),
    hasPhotos: record.hasPhotos,
    condition: record.condition,
    isForTrade: record.isForTrade,
    isForSale: record.isForSale,
    ...(record.askingPriceAgorot !== undefined
      ? { askingPriceAgorot: record.askingPriceAgorot }
      : {}),
    areaName: city?.[language] ?? record.areaName,
    ...(from ? { distanceKm: distanceKm(from, record._geoloc) } : {}),
  };
}
