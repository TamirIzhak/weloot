import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  View,
  type TextInputInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { ListingFilters, ListingSort, PlatformKey } from '@weloot/shared';

import { Button, Chip, cn, ErrorState, GameIcon, Input, Skeleton, Text } from '@/components';
import { ListingGrid } from '@/features/listings/grid/ListingGrid';
import type { ListingTileData } from '@/features/listings/grid/ListingTile';
import { useBrowsingLocation } from '@/features/location/browsingLocation';
import { LocationChip } from '@/features/location/LocationChip';
import { useWantToggle } from '@/features/wantlist/useWantToggle';
import { useWantlist } from '@/features/wantlist/wantlistApi';
import { WantChest } from '@/features/wantlist/WantChest';
import { currentLanguage, formatNumber } from '@/i18n';
import { useHideOnScroll, useTabBarInset } from '@/navigation/TabBarVisibility';
import { colors } from '@/theme/tokens';

import { EmptySearch } from './EmptySearch';
import { FiltersScreen } from './FiltersScreen';
import { useRecentSearches } from './recentSearches';
import { ActiveFilters, ResultsBar } from './ResultsBar';
import { MAP_AVAILABLE, ResultsMap } from './ResultsMap';
import {
  activeFilters,
  EMPTY_FILTERS,
  toListingFilters,
  toTile,
  type SearchFilterState,
} from './searchFilters';
import { SuggestedGames } from './SuggestedGames';
import { usePopularGames } from './usePopularGames';
import {
  FILTER_COUNT_DELAY_MS,
  LISTING_SEARCH_DELAY_MS,
  logSearch,
  SORTED_RESULTS,
  useListingSearch,
  type ListingSearchParams,
  type ListingSearchState,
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
          <Text variant="heading">{t('tabs.search')}</Text>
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

function Results({
  state,
  query,
  filters,
  sort,
  onSort,
  map,
  onMap,
  area,
  onClearFilters,
  onPlatform,
  onRadius,
  onSearch,
}: {
  state: ListingSearchState;
  query: string;
  filters: ListingFilters;
  sort: ListingSort;
  onSort: (sort: ListingSort) => void;
  /** Show the results on the map instead of the grid. */
  map: boolean;
  onMap: (map: boolean) => void;
  area: SearchArea | null;
  onClearFilters: () => void;
  onPlatform: (platform: PlatformKey) => void;
  onRadius: (radiusKm: number | null) => void;
  onSearch: (query: string) => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const language = currentLanguage();
  const onScroll = useHideOnScroll();
  const bottomInset = useTabBarInset();
  const want = useWantToggle();

  switch (state.status) {
    case 'notConfigured':
      return (
        <Text tone="muted" className="px-4" testID="search-not-configured">
          {t('search.notConfigured')}
        </Text>
      );
    case 'loading':
      return <SkeletonGrid />;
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

  if (state.hits.length === 0) {
    return (
      <EmptySearch
        query={query}
        filters={filters}
        area={area}
        onPlatform={onPlatform}
        onRadius={onRadius}
        onClearFilters={onClearFilters}
        onSearch={onSearch}
      />
    );
  }

  const open = (item: ListingTileData) =>
    router.push({ pathname: '/listings/[id]', params: { id: item.id } });
  const chest = (item: ListingTileData) => (
    <WantChest
      wanted={want.isWanted(item.igdbGameId, item.platform)}
      title={item.gameTitle}
      coverImageId={item.coverImageId}
      onPress={() =>
        want.toggle({
          igdbGameId: item.igdbGameId,
          platform: item.platform,
          gameTitle: item.gameTitle,
        })
      }
      testID={`want-${item.id}`}
    />
  );
  return (
    <View className="flex-1 gap-2">
      <ResultsBar
        total={state.total}
        sort={sort}
        hasLocation={area !== null}
        onSort={onSort}
        {...(map ? { onList: () => onMap(false) } : {})}
      />
      {map ? (
        <ResultsMap
          hits={state.hits}
          area={area}
          onPressItem={open}
          renderAccessory={chest}
          bottomInset={bottomInset}
        />
      ) : (
        <ListingGrid
          items={state.hits.map((hit) => toTile(hit, area, language))}
          onPressItem={open}
          renderAccessory={chest}
          onScroll={onScroll}
          onEndReached={state.hasMore ? state.loadMore : undefined}
          bottomInset={bottomInset + (MAP_AVAILABLE ? 56 : 0)}
          ListFooterComponent={
            state.loadingMore ? (
              <ActivityIndicator color={colors.primary} style={{ paddingVertical: 16 }} />
            ) : undefined
          }
          testID="search-results"
        />
      )}
      {MAP_AVAILABLE && !map ? (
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
  const language = currentLanguage();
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
                label={t('search.popular.game', {
                  title: game.title,
                  count: formatNumber(game.count, language),
                })}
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
