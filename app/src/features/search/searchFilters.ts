import {
  CONDITIONS,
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

/** What the Search tab's filter screen holds. */
export type SearchFilterState = {
  /** Any of these; none chosen = all. */
  platforms: PlatformKey[];
  /** Not older consoles' copies that play on them. */
  exactConsoles?: boolean;
  genres: GenreKey[];
  /** Only games on the user's want list. */
  wanted?: boolean;
  /** Only games of people who want one of the user's. */
  swappable?: boolean;
  /** Only listings with real photos. */
  withPhotos?: boolean;
  /** Unset = nearest first. */
  sort?: 'new' | 'price';
  mode?: 'trade' | 'sale';
  /** This condition or better. */
  minCondition?: Exclude<Condition, 'acceptable'>;
  /** At most this price, in whole shekels. */
  maxShekels?: number;
  /** Unset = the user's search radius (Settings, default 25 km). */
  radiusKm?: number | null;
};

export const EMPTY_FILTERS: SearchFilterState = { platforms: [], genres: [] };

/** Where the price bar stops, in shekels; past the last one, any price. */
export const PRICE_STOPS = [50, 100, 150, 200, 300] as const;

/** Whole shekels from a price field, or undefined when it's empty or not a number. */
export function parseShekels(text: string): number | undefined {
  const digits = text.replace(/[^\d]/g, '');
  if (digits === '') return undefined;
  return Number.parseInt(digits, 10);
}

/** One filter that is set, for the row above the results, and how to take it off. */
export type ActiveFilter = {
  key:
    | 'swappable'
    | 'wanted'
    | 'photos'
    | 'platforms'
    | 'genres'
    | 'mode'
    | 'price'
    | 'condition'
    | 'radius';
  cleared: SearchFilterState;
};

/** The filters that are set, in the order of the filter screen. The order of results isn't one. */
export function activeFilters(state: SearchFilterState): ActiveFilter[] {
  const without = (patch: Partial<SearchFilterState>) => ({ ...state, ...patch });
  const all: (ActiveFilter | false)[] = [
    state.swappable === true && { key: 'swappable', cleared: without({ swappable: undefined }) },
    state.wanted === true && { key: 'wanted', cleared: without({ wanted: undefined }) },
    state.withPhotos === true && { key: 'photos', cleared: without({ withPhotos: undefined }) },
    state.platforms.length > 0 && {
      key: 'platforms',
      cleared: without({ platforms: [], exactConsoles: undefined }),
    },
    state.mode !== undefined && { key: 'mode', cleared: without({ mode: undefined }) },
    state.radiusKm !== undefined && { key: 'radius', cleared: without({ radiusKm: undefined }) },
    state.maxShekels !== undefined && { key: 'price', cleared: without({ maxShekels: undefined }) },
    state.minCondition !== undefined && {
      key: 'condition',
      cleared: without({ minCondition: undefined }),
    },
    state.genres.length > 0 && { key: 'genres', cleared: without({ genres: [] }) },
  ];
  return all.filter((filter) => filter !== false);
}

/** Adds a choice to a list, or takes it off. */
export const toggled = <T>(list: readonly T[], item: T): T[] =>
  list.includes(item) ? list.filter((other) => other !== item) : [...list, item];

/** The index filters for what's chosen. */
export function toListingFilters(
  state: SearchFilterState,
  excludeUserIds: readonly string[],
  wantedGameIds: readonly number[] = [],
  swapPartnerIds: readonly string[] = [],
): ListingFilters {
  return {
    ...(state.platforms.length > 0
      ? { [state.exactConsoles ? 'platforms' : 'playableOn']: [...state.platforms].sort() }
      : {}),
    ...(state.genres.length > 0 ? { genres: [...state.genres].sort() } : {}),
    ...(state.wanted && wantedGameIds.length > 0
      ? { gameIds: [...new Set(wantedGameIds)].sort((a, b) => a - b) }
      : {}),
    ...(state.swappable && swapPartnerIds.length > 0 ? { swapWithUserIds: swapPartnerIds } : {}),
    ...(state.withPhotos ? { withPhotos: true } : {}),
    ...(state.mode ? { mode: state.mode } : {}),
    ...(state.minCondition
      ? { conditions: CONDITIONS.slice(0, CONDITIONS.indexOf(state.minCondition) + 1) }
      : {}),
    // Cheapest first only makes sense for listings with a price.
    ...(state.sort === 'price' ? { minPriceAgorot: 0 } : {}),
    ...(state.maxShekels !== undefined
      ? { maxPriceAgorot: shekelsToAgorot(state.maxShekels) }
      : {}),
    ...(excludeUserIds.length > 0 ? { excludeUserIds: [...excludeUserIds].sort() } : {}),
  };
}

/** For this long a listing says it's new. */
const JUST_LISTED_MS = 24 * 60 * 60 * 1000;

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
    ...(record.playsOn ? { playsOn: record.playsOn } : {}),
    ...(record.coverImageId ? { coverImageId: record.coverImageId } : {}),
    ...(record.photoPath ? { photoPath: record.photoPath } : {}),
    ...(record.photoPaths ? { photoPaths: record.photoPaths } : {}),
    hasPhotos: record.hasPhotos,
    ...(Date.now() - record.createdAtMs < JUST_LISTED_MS ? { justListed: true } : {}),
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
