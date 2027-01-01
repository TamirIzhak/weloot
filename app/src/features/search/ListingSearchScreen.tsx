import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  BackHandler,
  Pressable,
  ScrollView,
  View,
  type TextInputInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  dealt,
  type ListingFilters,
  type ListingRecord,
  type ListingSort,
  type PlatformKey,
} from '@weloot/shared';

import {
  Button,
  Chip,
  cn,
  ErrorState,
  GameIcon,
  Input,
  Skeleton,
  Text,
  SignHeading,
} from '@/components';
import { useRequireAuth } from '@/features/auth/authGate';
import { ListingGrid } from '@/features/listings/grid/ListingGrid';
import { onConsoles } from '@/features/listings/grid/worksOn';
import type { ListingTileData } from '@/features/listings/grid/ListingTile';
import { useBrowsingLocation } from '@/features/location/browsingLocation';
import { LocationChip } from '@/features/location/LocationChip';
import { useDeal } from '@/features/refresh/useDeal';
import { usePull } from '@/features/refresh/usePull';
import { ChestLoader } from '@/features/wantlist/ChestLoader';
import { useWantButton } from '@/features/wantlist/useWantButton';
import { useWantlist } from '@/features/wantlist/wantlistApi';
import { currentLanguage } from '@/i18n';
import { useHideOnScroll, useTabBarInset } from '@/navigation/TabBarVisibility';
import { colors } from '@/theme/tokens';

import { FiltersScreen } from './FiltersScreen';
import { useRecentSearches } from './recentSearches';
import { ActiveFilters, ResultsBar } from './ResultsBar';
import { GamesMap, type MapMemory } from './GamesMap';
import { startRegion } from './mapPoints';
import { MAP_AVAILABLE } from './mapStyle';
import { NothingFound } from './NothingFound';
import {
  activeFilters,
  EMPTY_FILTERS,
  toListingFilters,
  toTile,
  type SearchFilterState,
} from './searchFilters';
import { SuggestedGames } from './SuggestedGames';
import { useEmptySuggestions } from './useEmptySuggestions';
import { useOtherListings } from './useOtherListings';
import { usePopularGames } from './usePopularGames';
import {
  distanceBand,
  FILTER_COUNT_DELAY_MS,
  LISTING_SEARCH_DELAY_MS,
  LISTINGS_PER_PAGE,
  logSearch,
  SORTED_RESULTS,
  useListingSearch,
  type ListingSearchParams,
  type ListingSearch,
  type SearchArea,
} from './useListingSearch';
import { useSwapPartners } from './useSwapPartners';
import { useViewer } from './useViewer';

/**
 * Search tab (PRD W4, #18): listings by game title over the `listings` index, with filters (console, trade/sale,
 * condition, price, distance from the browsing location) and results in the adaptive grid. An empty query with no
 * filters shows recent searches and popular games. The searcher's own and blocked users' listings never show.
 */
export function ListingSearchScreen({ typeRequest }: { typeRequest?: string }) {
  const { t } = useTranslation();
  const viewer = useViewer();
  const browsing = useBrowsingLocation((s) => s.location);
  const addRecent = useRecentSearches((s) => s.add);

  const input = useRef<TextInputInstance>(null);
  useEffect(() => {
    if (!typeRequest) return;
    // Once the tab is in front: the keyboard doesn't open for a screen still on its way.
    const timer = setTimeout(() => input.current?.focus(), 150);
    return () => clearTimeout(timer);
  }, [typeRequest]);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<SearchFilterState>(EMPTY_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [browseAll, setBrowseAll] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  /** Where the map was, for the search it showed. */
  const [mapMemory, setMapMemory] = useState<{ search: string; memory: MapMemory } | null>(null);
  // The map is a way to look at the results: Android's back button closes it, not the search.
  useFocusEffect(
    useCallback(() => {
      if (!mapOpen) return;
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        setMapOpen(false);
        return true;
      });
      return () => back.remove();
    }, [mapOpen]),
  );

  const radiusKm = filters.radiusKm === undefined ? viewer.radiusKm : filters.radiusKm;
  const area: SearchArea | null = browsing
    ? { lat: browsing.lat, lng: browsing.lng, radiusKm }
    : null;
  const wants = useWantlist(viewer.uid);
  const wantedIds = wants.status === 'ready' ? wants.items.map((want) => want.igdbGameId) : [];
  const swapPartners = useSwapPartners(viewer.uid, filtersOpen);
  const filterCount = activeFilters(filters).length;
  const searching = query.trim() !== '' || filterCount > 0 || browseAll;
  const sort: ListingSort = filters.sort ?? 'near';
  const listingFilters = toListingFilters(filters, viewer.excludedUserIds, wantedIds, swapPartners);
  // One search for the count on the filter screen and for the results behind it.
  const params =
    searching && !viewer.pending
      ? {
          query,
          filters: listingFilters,
          area,
          sort,
          // The map shows everything found at once, from one search.
          ...(mapOpen ? { perPage: SORTED_RESULTS } : {}),
        }
      : null;
  const state = useListingSearch(
    params,
    filtersOpen ? FILTER_COUNT_DELAY_MS : LISTING_SEARCH_DELAY_MS,
  );
  const searchKey = JSON.stringify({ query, listingFilters, area });
  const seen = !filtersOpen && state.status === 'ready' ? JSON.stringify(params) : '';
  const total = state.status === 'ready' ? state.total : 0;
  const logged = useRef('');
  useEffect(() => {
    if (seen === '' || seen === logged.current) return;
    logged.current = seen;
    logSearch(JSON.parse(seen) as ListingSearchParams, total);
  }, [seen, total]);

  const search = (text: string) => {
    setQuery(text);
    addRecent(text);
  };

  return (
    <SafeAreaView className="flex-1 bg-bg" edges={['top']} testID="search-screen">
      <View className="gap-3 px-4 pb-3 pt-2">
        <View className="flex-row items-center justify-between gap-3">
          <SignHeading sign="search" title={t('tabs.search')} />
          <LocationChip />
        </View>
        <View className="flex-row items-center gap-2.5">
          <Input
            ref={input}
            hideLabel
            label={t('search.input.label')}
            placeholder={t('search.input.placeholder')}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => addRecent(query)}
            autoCorrect={false}
            returnKeyType="search"
            className="flex-1"
            testID="search-input"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              filterCount > 0
                ? t('search.filters.buttonCount', { count: filterCount })
                : t('search.filters.button')
            }
            onPress={() => setFiltersOpen(true)}
            className={cn(
              'h-12 w-12 items-center justify-center rounded-button border-[3px]',
              filterCount > 0
                ? 'border-primary bg-primary'
                : 'border-border bg-surface active:bg-surface-raised',
            )}
            testID="search-filters-toggle"
          >
            <GameIcon
              name="filter"
              size={26}
              color={filterCount > 0 ? colors['on-primary'] : colors.primary}
            />
            {filterCount > 0 ? (
              <View
                className="absolute -end-2 -top-2 h-6 min-w-6 items-center justify-center rounded-chip bg-text-primary px-1"
                testID="filter-count"
              >
                <Text variant="caption" className="font-medium text-bg">
                  {filterCount}
                </Text>
              </View>
            ) : null}
          </Pressable>
        </View>
      </View>
      <FiltersScreen
        visible={filtersOpen}
        value={filters}
        onChange={setFilters}
        defaultRadiusKm={viewer.radiusKm}
        hasLocation={browsing !== null}
        hasWants={wantedIds.length > 0}
        hasSwapPartners={swapPartners.length > 0}
        total={state.status === 'ready' ? state.total : null}
        onDone={() => setFiltersOpen(false)}
      />
      {searching && filterCount > 0 ? (
        <View className="pb-2">
          <ActiveFilters state={filters} onChange={setFilters} />
        </View>
      ) : null}
      {searching && viewer.pending ? (
        <SkeletonGrid />
      ) : searching ? (
        <Results
          state={state}
          query={query}
          filters={listingFilters}
          sort={sort}
          onSort={(next) => setFilters({ ...filters, sort: next === 'near' ? undefined : next })}
          map={mapOpen}
          onMap={setMapOpen}
          mapMemory={mapMemory?.search === searchKey ? mapMemory.memory : null}
          onMapMove={(memory) => setMapMemory({ search: searchKey, memory })}
          area={area}
          onClearFilters={() => setFilters(EMPTY_FILTERS)}
          onPlatform={(platform) => setFilters({ ...filters, platforms: [platform] })}
          onRadius={(km) => setFilters({ ...filters, radiusKm: km })}
          onSearch={search}
        />
      ) : (
        <Idle area={area} onSearch={search} onBrowseAll={() => setBrowseAll(true)} />
      )}
    </SafeAreaView>
  );
}

/** Enough of the results to tell what they're like. */
const TASTE_HITS = 3;
/** About what's on screen when the list is pulled down. */
const ON_SCREEN = 9;
const NO_HITS: ListingRecord[] = [];
const NO_USERS: readonly string[] = [];

function Results({
  state,
  query,
  filters,
  sort,
  onSort,
  map,
  onMap,
  mapMemory,
  onMapMove,
  area,
  onClearFilters,
  onPlatform,
  onRadius,
  onSearch,
}: {
  state: ListingSearch;
  query: string;
  filters: ListingFilters;
  sort: ListingSort;
  onSort: (sort: ListingSort) => void;
  /** Show the results on the map instead of the grid. */
  map: boolean;
  onMap: (map: boolean) => void;
  /** Where the map was when it last showed these results. */
  mapMemory: MapMemory | null;
  onMapMove: (memory: MapMemory) => void;
  area: SearchArea | null;
  onClearFilters: () => void;
  onPlatform: (platform: PlatformKey) => void;
  onRadius: (radiusKm: number | null) => void;
  onSearch: (query: string) => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const language = currentLanguage();
  const bottomInset = useTabBarInset();
  const wantButton = useWantButton();
  const { deal, next } = useDeal();
  const found = state.status === 'ready' ? state.hits : NO_HITS;
  // Looking around, a pull shuffles games that are equally near. What was typed or sorted keeps its order.
  const hits =
    query.trim() === '' && sort === 'near'
      ? dealt(found, deal, (hit) => hit.objectID, {
          page: LISTINGS_PER_PAGE,
          group: distanceBand(area),
        })
      : found;
  const nothing = state.status === 'ready' && hits.length === 0;
  const suggestions = useEmptySuggestions(nothing ? { query, filters, area } : null);
  // What the search was about: the games it found, or the one it meant.
  const taste = {
    genres: [
      ...new Set([
        ...(filters.genres ?? []),
        ...found.slice(0, TASTE_HITS).flatMap((hit) => hit.genres),
        ...(suggestions?.game?.genres ?? []),
      ]),
    ],
    platforms: filters.platforms ?? filters.playableOn ?? [],
  };
  // Other listings load when these run out, and stay for the next searches.
  const [ranOut, setRanOut] = useState(false);
  const similar = nothing ? (suggestions?.similar ?? NO_HITS) : NO_HITS;
  const others = useOtherListings({
    on: ranOut || nothing,
    area,
    excludeUserIds: filters.excludeUserIds ?? NO_USERS,
    shown: [...hits, ...similar],
    taste,
    deal,
  });
  const pull = usePull({
    load: () => Promise.all([state.reload(), others.reload()]),
    deal: () => {
      const rest = others.hits ?? [];
      next(
        [...hits.slice(0, ON_SCREEN), ...rest.slice(0, ON_SCREEN)].map((hit) => hit.objectID),
        [...hits, ...rest].map((hit) => hit.objectID),
      );
    },
  });
  const onScroll = useHideOnScroll(pull.scrollY);

  switch (state.status) {
    case 'notConfigured':
      return (
        <Text tone="muted" className="px-4" testID="search-not-configured">
          {t('search.notConfigured')}
        </Text>
      );
    case 'loading':
      return map ? (
        <View className="flex-1 items-center justify-center pb-20">
          <ChestLoader label={t('search.map.loading')} testID="map-loading" />
        </View>
      ) : (
        <SkeletonGrid />
      );
    case 'error':
      return (
        <ErrorState
          title={t('search.error')}
          retryLabel={t('common.tryAgain')}
          onRetry={state.retry}
          className="mx-4"
          testID="search-error"
        />
      );
    case 'ready':
      break;
  }

  const open = (item: ListingTileData) =>
    router.push({ pathname: '/listings/[id]', params: { id: item.id } });
  const tile = (hit: ListingRecord) =>
    onConsoles(toTile(hit, area, language), filters.playableOn ?? []);
  // Below everything that was found, and never mixed with it.
  const rest = state.hasMore ? [] : [...similar, ...(others.hits ?? [])];
  const onMapNow = map && !nothing;
  const loadingMore = state.loadingMore || others.loadingMore || (ranOut && others.hits === null);
  const reachedEnd = () => {
    if (state.hasMore) state.loadMore();
    else if (others.loadMore) others.loadMore();
    else setRanOut(true);
  };
  return (
    <View className="flex-1 gap-2">
      {nothing ? null : (
        <ResultsBar
          total={state.total}
          sort={sort}
          hasLocation={area !== null}
          onSort={onSort}
          {...(map ? { onList: () => onMap(false) } : {})}
        />
      )}
      {onMapNow ? (
        <GamesMap
          games={hits.map((hit) => ({ tile: tile(hit), _geoloc: hit._geoloc }))}
          start={mapMemory ?? { region: startRegion(hits, area), selected: null }}
          onMove={onMapMove}
          onPressItem={open}
          bottomInset={bottomInset}
          testID="results-map"
        />
      ) : (
        <ListingGrid
          items={hits.map(tile)}
          header={
            nothing ? (
              <NothingFound
                query={query}
                filters={filters}
                area={area}
                suggestions={suggestions}
                onPlatform={onPlatform}
                onRadius={onRadius}
                onClearFilters={onClearFilters}
                onSearch={onSearch}
              />
            ) : undefined
          }
          more={{
            items: rest.map(tile),
            title: t('search.others.title'),
            body: t(area ? 'search.others.bodyNear' : 'search.others.body'),
          }}
          onPressItem={open}
          renderAccessory={wantButton}
          onScroll={onScroll}
          pull={pull}
          onEndReached={reachedEnd}
          bottomInset={bottomInset + (MAP_AVAILABLE && !nothing ? 56 : 0)}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator color={colors.primary} style={{ paddingVertical: 16 }} />
            ) : others.hits && !others.loadMore && !state.hasMore ? (
              <End onSearch={onSearch} />
            ) : undefined
          }
          testID="search-results"
        />
      )}
      {MAP_AVAILABLE && !map && !nothing ? (
        // Floating within the thumb's reach, clear of the tab bar and its plus.
        <View
          className="absolute inset-x-0 items-center"
          style={{ bottom: bottomInset + 14 }}
          pointerEvents="box-none"
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('search.map.showMap')}
            onPress={() => onMap(true)}
            className="h-12 flex-row items-center gap-2 rounded-button border-[3px] border-border bg-surface-raised px-4 active:bg-surface"
            testID="search-map-toggle"
          >
            <GameIcon name="distance" size={22} />
            <Text variant="subheading" className="text-[22px]">
              {t('search.map.map')}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/** Every listing was shown: games to swipe through in Quick Match, which has thousands, or to search for. */
function End({ onSearch }: { onSearch: (query: string) => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const requireAuth = useRequireAuth();
  return (
    <View className="gap-4 py-4" testID="search-end">
      <Text tone="secondary" className="text-center">
        {t('search.others.end')}
      </Text>
      <Button
        variant="secondary"
        label={t('quickMatch.title')}
        onPress={() => requireAuth('stash', () => router.push('/matches'))}
        testID="search-end-quick-match"
      />
      <SuggestedGames onSearch={onSearch} />
    </View>
  );
}

const SKELETON_TILES = Array.from({ length: 6 }, (_, i) => i);

/** Placeholder tiles while the first page loads (real work in progress, PRD §1.2). */
function SkeletonGrid() {
  return (
    <View className="flex-row flex-wrap gap-3 px-4" testID="search-loading">
      {SKELETON_TILES.map((i) => (
        <Skeleton key={i} className="aspect-[3/4] w-[47%] rounded-card" />
      ))}
    </View>
  );
}

/** Empty query, no filters: recent searches, popular games (or games to try, with nothing listed yet) and a way to browse everything. */
function Idle({
  area,
  onSearch,
  onBrowseAll,
}: {
  area: SearchArea | null;
  onSearch: (query: string) => void;
  onBrowseAll: () => void;
}) {
  const { t } = useTranslation();
  const recent = useRecentSearches((s) => s.queries);
  const removeRecent = useRecentSearches((s) => s.remove);
  const clearRecent = useRecentSearches((s) => s.clear);
  const popular = usePopularGames(area);
  const bottomInset = useTabBarInset();

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerClassName="gap-6 px-4"
      contentContainerStyle={{ paddingBottom: bottomInset }}
      testID="search-idle"
    >
      {recent.length > 0 ? (
        <View className="gap-2" testID="search-recent">
          <View className="flex-row items-center justify-between">
            <Text variant="label" tone="secondary">
              {t('search.recent.title')}
            </Text>
            <Button variant="ghost" label={t('search.recent.clear')} onPress={clearRecent} />
          </View>
          {recent.map((q) => (
            <View key={q} className="flex-row items-center gap-2">
              <Pressable
                accessibilityRole="button"
                onPress={() => onSearch(q)}
                className="flex-1 flex-row items-center gap-2 py-2"
                testID={`recent-${q}`}
              >
                <Ionicons name="time-outline" size={18} color={colors['text-muted']} />
                <Text numberOfLines={1} className="flex-1">
                  {q}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('search.recent.remove', { query: q })}
                onPress={() => removeRecent(q)}
                hitSlop={8}
              >
                <Ionicons name="close" size={18} color={colors['text-muted']} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      {popular === null ? null : popular.length > 0 ? (
        <View className="gap-2" testID="search-popular">
          <Text variant="label" tone="secondary">
            {t(area ? 'search.popular.nearYou' : 'search.popular.title')}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {popular.map((game) => (
              <Chip
                key={game.title}
                label={game.title}
                onPress={() => onSearch(game.title)}
                testID={`popular-${game.title}`}
              />
            ))}
          </View>
        </View>
      ) : (
        <SuggestedGames onSearch={onSearch} />
      )}
      <Button
        variant="secondary"
        label={t(area ? 'search.browseNearYou' : 'search.browseAll')}
        onPress={onBrowseAll}
        testID="search-browse-all"
      />
    </ScrollView>
  );
}
