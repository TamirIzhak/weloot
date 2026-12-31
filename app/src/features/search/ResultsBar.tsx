import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';

import { PLATFORMS, shekelsToAgorot, type ListingSort } from '@weloot/shared';

import { Chip, GameIcon, mediumIcon, Text, type GameIconName } from '@/components';
import { DensityToggle } from '@/features/listings/grid/ListingGrid';
import { currentLanguage, formatNumber, formatPrice } from '@/i18n';
import { colors } from '@/theme/tokens';

import { activeFilters, type ActiveFilter, type SearchFilterState } from './searchFilters';

/** What a set filter says, in the words of the filter screen. */
function useFilterText(state: SearchFilterState) {
  const { t } = useTranslation();
  const language = currentLanguage();
  return (key: ActiveFilter['key']): { icon: GameIconName; label: string } => {
    switch (key) {
      case 'swappable':
        return { icon: 'trade', label: t('search.filters.swappable') };
      case 'wanted':
        return { icon: 'wanted', label: t('search.filters.wanted') };
      case 'photos':
        return { icon: 'photos', label: t('search.filters.withPhotos') };
      case 'platforms':
        return {
          icon: state.platforms[0] ? mediumIcon(state.platforms[0]) : 'disc',
          label: state.platforms.map((platform) => PLATFORMS[platform].label).join(', '),
        };
      case 'genres':
        return {
          icon: state.genres[0] ?? 'rpg',
          label: state.genres.map((genre) => t(`genres.${genre}`)).join(', '),
        };
      case 'mode':
        return state.mode === 'sale'
          ? { icon: 'sale', label: t('search.filters.sale') }
          : { icon: 'trade', label: t('search.filters.trade') };
      case 'price':
        return {
          icon: 'sale',
          label: t('search.filters.upTo', {
            value: formatPrice(shekelsToAgorot(state.maxShekels ?? 0), language),
          }),
        };
      case 'condition': {
        const condition = state.minCondition ?? 'good';
        const label = t(`listings.condition.${condition}`);
        return {
          icon: condition,
          label:
            condition === 'new_sealed'
              ? label
              : t('search.filters.conditionUp', { condition: label }),
        };
      }
      case 'radius':
        return {
          icon: 'distance',
          label:
            state.radiusKm === null || state.radiusKm === undefined
              ? t('search.filters.anywhere')
              : t('search.filters.upTo', { value: t('common.km', { value: state.radiusKm }) }),
        };
    }
  };
}

/** The filters that are set, above the results: a tap takes one off. */
export function ActiveFilters({
  state,
  onChange,
}: {
  state: SearchFilterState;
  onChange: (next: SearchFilterState) => void;
}) {
  const { t } = useTranslation();
  const text = useFilterText(state);
  const filters = activeFilters(state);
  if (filters.length === 0) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      className="grow-0"
      contentContainerClassName="gap-2 px-4"
      testID="active-filters"
    >
      {filters.map(({ key, cleared }) => {
        const { icon, label } = text(key);
        return (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityLabel={t('search.filters.remove', { filter: label })}
            onPress={() => onChange(cleared)}
            className="min-h-11 max-w-[260px] flex-row items-center gap-1.5 rounded-button border-[3px] border-border bg-surface px-2.5 active:bg-surface-raised"
            testID={`active-filter-${key}`}
          >
            <GameIcon name={icon} size={17} />
            <Text variant="subheading" numberOfLines={1} className="shrink text-[20px]">
              {label}
            </Text>
            <Ionicons name="close" size={16} color={colors['text-secondary']} />
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const SORTS: ListingSort[] = ['near', 'new', 'price'];

/** How many games were found, their order (a tap opens the choices) and how many show per row; or the way back from the map. */
export function ResultsBar({
  total,
  sort,
  hasLocation,
  onSort,
  onList,
}: {
  total: number;
  sort: ListingSort;
  /** Nothing to be near to without a location: the plain search order. */
  hasLocation: boolean;
  onSort: (sort: ListingSort) => void;
  /** On the map, where order and rows mean nothing: goes back to the list. */
  onList?: () => void;
}) {
  const { t } = useTranslation();
  const [choosing, setChoosing] = useState(false);
  const name = (key: ListingSort) =>
    t(`search.filters.sortBy.${key === 'near' && !hasLocation ? 'best' : key}`);
  return (
    <View className="gap-2 px-4">
      <View className="flex-row items-center gap-3">
        <Text className="flex-1" numberOfLines={1} testID="search-count">
          {total === 1
            ? t('search.results.one')
            : t('search.results.count', { count: formatNumber(total, currentLanguage()) })}
        </Text>
        {onList ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('search.map.showList')}
            onPress={onList}
            className="min-h-11 flex-row items-center gap-1.5"
            testID="search-list-toggle"
          >
            <Ionicons name="list" size={20} color={colors.primary} />
            <Text variant="subheading" tone="accent" className="text-[21px]">
              {t('search.map.list')}
            </Text>
          </Pressable>
        ) : (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t('search.filters.sort')}: ${name(sort)}`}
              accessibilityState={{ expanded: choosing }}
              onPress={() => setChoosing((open) => !open)}
              className="min-h-11 flex-row items-center gap-1.5"
              testID="search-sort"
            >
              <GameIcon name="sort" size={20} />
              <Text variant="subheading" tone="accent" className="text-[21px]">
                {name(sort)}
              </Text>
            </Pressable>
            <DensityToggle />
          </>
        )}
      </View>
      {choosing && !onList ? (
        <View className="flex-row flex-wrap gap-2" testID="sort-choices">
          {SORTS.map((key) => (
            <Chip
              key={key}
              label={name(key)}
              selected={sort === key}
              onPress={() => {
                setChoosing(false);
                onSort(key);
              }}
              testID={`filter-sort-${key}`}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}
