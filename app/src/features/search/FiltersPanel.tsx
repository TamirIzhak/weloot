import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import {
  CONDITIONS,
  GENRE_KEYS,
  nearestRadiusStop,
  PLATFORM_KEYS,
  PLATFORMS,
  RADIUS_STOPS_KM,
  type Condition,
  type ListingSort,
} from '@weloot/shared';

import { Button, Chip, Input, StepSlider, Text } from '@/components';
import { useTabBarInset } from '@/navigation/TabBarVisibility';

import { EMPTY_FILTERS, type SearchFilterState } from './searchFilters';

const SORTS: ListingSort[] = ['near', 'new', 'price'];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-2">
      <Text variant="label" tone="secondary">
        {title}
      </Text>
      <View className="flex-row flex-wrap gap-2">{children}</View>
    </View>
  );
}

/** Search filters (PRD W4): order, console, trade/sale, condition, price and distance. Changes apply as they're made. */
export function FiltersPanel({
  value,
  onChange,
  defaultRadiusKm,
  hasLocation,
  hasWants,
  hasSwapPartners,
  onDone,
}: {
  value: SearchFilterState;
  onChange: (next: SearchFilterState) => void;
  /** The user's search radius (Settings), used while no distance is picked here. */
  defaultRadiusKm: number;
  /** Distance needs a browsing location. */
  hasLocation: boolean;
  /** Whether the want list has games to filter by. */
  hasWants: boolean;
  /** Whether anyone with games to trade wants one of the user's. */
  hasSwapPartners: boolean;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const bottomInset = useTabBarInset();
  const set = (patch: Partial<SearchFilterState>) => onChange({ ...value, ...patch });
  const toggleCondition = (condition: Condition) =>
    set({
      conditions: value.conditions.includes(condition)
        ? value.conditions.filter((c) => c !== condition)
        : [...value.conditions, condition],
    });
  const radius = value.radiusKm === undefined ? defaultRadiusKm : value.radiusKm;

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerClassName="gap-5 px-4"
      contentContainerStyle={{ paddingBottom: bottomInset }}
      testID="search-filters"
    >
      <Section title={t('search.filters.sort')}>
        {SORTS.map((sort) => (
          <Chip
            key={sort}
            // Nothing to be near to without a location: the plain search order.
            label={t(`search.filters.sortBy.${sort === 'near' && !hasLocation ? 'best' : sort}`)}
            selected={(value.sort ?? 'near') === sort}
            onPress={() => set({ sort: sort === 'near' ? undefined : sort })}
            testID={`filter-sort-${sort}`}
          />
        ))}
      </Section>
      <Section title={t('search.filters.platform')}>
        <Chip
          label={t('search.filters.any')}
          selected={value.platform === undefined}
          onPress={() => set({ platform: undefined })}
          testID="filter-platform-any"
        />
        {PLATFORM_KEYS.map((key) => (
          <Chip
            key={key}
            label={PLATFORMS[key].label}
            selected={value.platform === key}
            onPress={() => set({ platform: value.platform === key ? undefined : key })}
            testID={`filter-platform-${key}`}
          />
        ))}
      </Section>
      <Section title={t('search.filters.genre')}>
        <Chip
          label={t('search.filters.any')}
          selected={value.genre === undefined}
          onPress={() => set({ genre: undefined })}
          testID="filter-genre-any"
        />
        {GENRE_KEYS.map((key) => (
          <Chip
            key={key}
            label={t(`genres.${key}`)}
            selected={value.genre === key}
            onPress={() => set({ genre: value.genre === key ? undefined : key })}
            testID={`filter-genre-${key}`}
          />
        ))}
      </Section>
      <Section title={t('search.filters.mine')}>
        {hasSwapPartners || value.swappable ? (
          <Chip
            label={t('search.filters.swappable')}
            selected={value.swappable === true}
            onPress={() => set({ swappable: value.swappable ? undefined : true })}
            testID="filter-swappable"
          />
        ) : null}
        {hasWants ? (
          <Chip
            label={t('search.filters.wanted')}
            selected={value.wanted === true}
            onPress={() => set({ wanted: value.wanted ? undefined : true })}
            testID="filter-wanted"
          />
        ) : null}
        <Chip
          label={t('search.filters.withPhotos')}
          selected={value.withPhotos === true}
          onPress={() => set({ withPhotos: value.withPhotos ? undefined : true })}
          testID="filter-photos"
        />
      </Section>
      <Section title={t('search.filters.mode')}>
        <Chip
          label={t('search.filters.any')}
          selected={value.mode === undefined}
          onPress={() => set({ mode: undefined })}
          testID="filter-mode-any"
        />
        <Chip
          label={t('search.filters.trade')}
          selected={value.mode === 'trade'}
          onPress={() => set({ mode: 'trade' })}
          testID="filter-mode-trade"
        />
        <Chip
          label={t('search.filters.sale')}
          selected={value.mode === 'sale'}
          onPress={() => set({ mode: 'sale' })}
          testID="filter-mode-sale"
        />
      </Section>
      <Section title={t('search.filters.condition')}>
        {CONDITIONS.map((condition) => (
          <Chip
            key={condition}
            label={t(`listings.condition.${condition}`)}
            selected={value.conditions.includes(condition)}
            onPress={() => toggleCondition(condition)}
            testID={`filter-condition-${condition}`}
          />
        ))}
      </Section>
      <View className="gap-2">
        <Text variant="label" tone="secondary">
          {t('search.filters.price')}
        </Text>
        <View className="flex-row gap-3">
          <Input
            label={t('search.filters.min')}
            value={value.minShekels}
            onChangeText={(text) => set({ minShekels: text.replace(/[^\d]/g, '') })}
            keyboardType="number-pad"
            maxLength={4}
            className="flex-1"
            testID="filter-price-min"
          />
          <Input
            label={t('search.filters.max')}
            value={value.maxShekels}
            onChangeText={(text) => set({ maxShekels: text.replace(/[^\d]/g, '') })}
            keyboardType="number-pad"
            maxLength={4}
            className="flex-1"
            testID="filter-price-max"
          />
        </View>
        <Text variant="caption" tone="muted">
          {t('search.filters.priceHint')}
        </Text>
      </View>
      {hasLocation ? (
        <StepSlider
          label={t('search.filters.distance')}
          stops={[
            ...RADIUS_STOPS_KM.map((km) => t('common.km', { value: km })),
            t('search.filters.anywhere'),
          ]}
          index={radius === null ? RADIUS_STOPS_KM.length : nearestRadiusStop(radius)}
          // Past the last distance: anywhere in Israel.
          onChange={(i) => set({ radiusKm: RADIUS_STOPS_KM[i] ?? null })}
          testID="filter-distance"
        />
      ) : (
        <Text variant="caption" tone="muted">
          {t('search.filters.distanceNeedsLocation')}
        </Text>
      )}
      <View className="gap-2">
        <Button label={t('search.filters.show')} onPress={onDone} testID="filters-done" />
        <Button
          variant="ghost"
          label={t('search.filters.reset')}
          onPress={() => onChange(EMPTY_FILTERS)}
          testID="filters-reset"
        />
      </View>
    </ScrollView>
  );
}
