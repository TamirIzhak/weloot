import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, Modal, Pressable, ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  GENRE_KEYS,
  nearestRadiusStop,
  PLATFORM_KEYS,
  PLATFORMS,
  PLAYS_OLDER,
  RADIUS_STOPS_KM,
  shekelsToAgorot,
} from '@weloot/shared';

import { Button, Chip, cn, GameIcon, mediumIcon, StepSlider, Text } from '@/components';
import { currentLanguage, formatNumber, formatPrice, isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

import { EMPTY_FILTERS, PRICE_STOPS, toggled, type SearchFilterState } from './searchFilters';

const CONDITIONS_UP = ['good', 'like_new', 'new_sealed'] as const;

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between">
        <Text variant="subheading">{title}</Text>
        {hint ? (
          <Text variant="caption" tone="secondary">
            {hint}
          </Text>
        ) : null}
      </View>
      <View className="flex-row flex-wrap gap-2">{children}</View>
    </View>
  );
}

type FiltersProps = {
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
  /** How many games match, once known. */
  total: number | null;
  onDone: () => void;
};

/**
 * Search filters (PRD W4) over the whole screen: for you, consoles, trade/buy, distance, price, condition and genres
 * (on their own screen). Changes apply as they're made; the button at the bottom says how many games match.
 */
export function FiltersScreen({ visible, ...props }: FiltersProps & { visible: boolean }) {
  const [genresOpen, setGenresOpen] = useState(false);
  const close = () => {
    setGenresOpen(false);
    props.onDone();
  };
  return (
    <Modal
      visible={visible}
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      // The phone's back button: from the genres to the filters, then to the results.
      onRequestClose={() => (genresOpen ? setGenresOpen(false) : close())}
    >
      <Filters
        {...props}
        onDone={close}
        genresOpen={genresOpen}
        onGenres={(open) => setGenresOpen(open)}
      />
    </Modal>
  );
}

function Filters({
  value,
  onChange,
  defaultRadiusKm,
  hasLocation,
  hasWants,
  hasSwapPartners,
  total,
  onDone,
  genresOpen,
  onGenres,
}: FiltersProps & { genresOpen: boolean; onGenres: (open: boolean) => void }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const language = currentLanguage();
  const set = (patch: Partial<SearchFilterState>) => onChange({ ...value, ...patch });
  const radius = value.radiusKm === undefined ? defaultRadiusKm : value.radiusKm;
  const priceStop = PRICE_STOPS.findIndex((stop) => stop === value.maxShekels);
  const show =
    total === null
      ? t('search.filters.show')
      : total === 0
        ? t('search.filters.showNone')
        : total === 1
          ? t('search.filters.showOne')
          : t('search.filters.showCount', { count: formatNumber(total, language) });

  return (
    <View className="flex-1 bg-bg" style={{ paddingTop: insets.top }}>
      <View className="flex-row items-center justify-between px-4 py-2">
        {genresOpen ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            onPress={() => onGenres(false)}
            className="-ms-2 h-11 w-11 items-center justify-center"
            testID="genres-back"
          >
            <Ionicons
              name={I18nManager.isRTL ? 'arrow-forward' : 'arrow-back'}
              size={26}
              color={colors['text-primary']}
            />
          </Pressable>
        ) : null}
        <Text variant="title" className="flex-1">
          {t(genresOpen ? 'search.filters.genre' : 'search.filters.title')}
        </Text>
        <Button
          variant="ghost"
          className="px-1"
          label={t('search.filters.reset')}
          onPress={() =>
            genresOpen
              ? set({ genres: [] })
              : onChange({ ...EMPTY_FILTERS, ...(value.sort ? { sort: value.sort } : {}) })
          }
          testID="filters-reset"
        />
      </View>
      {genresOpen ? (
        <ScrollView contentContainerClassName="gap-3 px-4 pb-6" testID="filter-genres">
          <Text tone="secondary">{t('search.filters.genresHint')}</Text>
          <View className="flex-row flex-wrap justify-between gap-y-2.5">
            {GENRE_KEYS.map((key) => {
              const selected = value.genres.includes(key);
              return (
                <Pressable
                  key={key}
                  accessibilityRole="togglebutton"
                  accessibilityLabel={t(`genres.${key}`)}
                  accessibilityState={{ selected }}
                  onPress={() => set({ genres: toggled(value.genres, key) })}
                  className={cn(
                    'min-h-[104px] w-[31.5%] items-center justify-center gap-2 rounded-card border-[3px] px-1 py-2',
                    selected ? 'border-primary bg-primary' : 'border-border bg-surface',
                  )}
                  testID={`filter-genre-${key}`}
                >
                  <GameIcon
                    name={key}
                    size={34}
                    color={selected ? colors['on-primary'] : colors.primary}
                  />
                  <Text
                    variant="subheading"
                    numberOfLines={2}
                    className={cn(
                      'text-center text-[20px] leading-[21px]',
                      selected && 'text-on-primary',
                    )}
                  >
                    {t(`genres.${key}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      ) : (
        <ScrollView contentContainerClassName="gap-4 px-4 pb-6" testID="search-filters">
          <Section title={t('search.filters.mine')}>
            {hasSwapPartners || value.swappable ? (
              <Chip
                icon="trade"
                label={t('search.filters.swappable')}
                selected={value.swappable === true}
                onPress={() => set({ swappable: value.swappable ? undefined : true })}
                testID="filter-swappable"
              />
            ) : null}
            {hasWants || value.wanted ? (
              <Chip
                icon="wanted"
                label={t('search.filters.wanted')}
                selected={value.wanted === true}
                onPress={() => set({ wanted: value.wanted ? undefined : true })}
                testID="filter-wanted"
              />
            ) : null}
            <Chip
              icon="photos"
              label={t('search.filters.withPhotos')}
              selected={value.withPhotos === true}
              onPress={() => set({ withPhotos: value.withPhotos ? undefined : true })}
              testID="filter-photos"
            />
          </Section>
          <Section title={t('search.filters.platform')} hint={t('search.filters.several')}>
            {PLATFORM_KEYS.map((key) => (
              <Chip
                key={key}
                icon={mediumIcon(key)}
                // Short, so the consoles fit in two rows.
                label={PLATFORMS[key].label.replace(/^Xbox (?=Series)/, '')}
                selected={value.platforms.includes(key)}
                onPress={() => set({ platforms: toggled(value.platforms, key) })}
                testID={`filter-platform-${key}`}
              />
            ))}
          </Section>
          {value.platforms.some((key) => {
            const older = PLAYS_OLDER[key];
            return older && !value.platforms.includes(older);
          }) ? (
            <View className="flex-row items-center justify-between gap-3">
              <Text className="flex-1">
                {t('search.filters.olderToo', {
                  consoles: value.platforms
                    .flatMap((key) => {
                      const older = PLAYS_OLDER[key];
                      return older && !value.platforms.includes(older)
                        ? [isolate(PLATFORMS[older].label)]
                        : [];
                    })
                    .join(', '),
                })}
              </Text>
              <Switch
                value={!value.exactConsoles}
                onValueChange={(on) => set({ exactConsoles: on ? undefined : true })}
                trackColor={{ true: colors.primary, false: colors.border }}
                thumbColor={colors['text-primary']}
                accessibilityLabel={t('search.filters.olderTooLabel')}
                testID="filter-older"
              />
            </View>
          ) : null}
          <Section title={t('search.filters.mode')}>
            <Chip
              label={t('search.filters.any')}
              selected={value.mode === undefined}
              onPress={() => set({ mode: undefined })}
              className="grow"
              testID="filter-mode-any"
            />
            <Chip
              icon="trade"
              label={t('search.filters.trade')}
              selected={value.mode === 'trade'}
              // A price is only for games on sale.
              onPress={() => set({ mode: 'trade', maxShekels: undefined })}
              className="grow"
              testID="filter-mode-trade"
            />
            <Chip
              icon="sale"
              label={t('search.filters.sale')}
              selected={value.mode === 'sale'}
              onPress={() => set({ mode: 'sale' })}
              className="grow"
              testID="filter-mode-sale"
            />
          </Section>
          {hasLocation ? (
            <StepSlider
              label={t('search.filters.distance')}
              stops={[
                ...RADIUS_STOPS_KM.map((km) =>
                  t('search.filters.upTo', { value: t('common.km', { value: km }) }),
                ),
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
          {value.mode === 'trade' ? null : (
            <StepSlider
              label={t('search.filters.price')}
              stops={[
                ...PRICE_STOPS.map((stop) =>
                  t('search.filters.upTo', { value: formatPrice(shekelsToAgorot(stop), language) }),
                ),
                t('search.filters.anyPrice'),
              ]}
              index={priceStop === -1 ? PRICE_STOPS.length : priceStop}
              onChange={(i) => set({ maxShekels: PRICE_STOPS[i] })}
              testID="filter-price"
            />
          )}
          {value.maxShekels !== undefined ? (
            <Text variant="caption" tone="muted">
              {t('search.filters.priceHint')}
            </Text>
          ) : null}
          <Section
            title={t('search.filters.condition')}
            hint={value.minCondition ? t('search.filters.conditionHint') : undefined}
          >
            <Chip
              label={t('search.filters.any')}
              selected={value.minCondition === undefined}
              onPress={() => set({ minCondition: undefined })}
              className="grow"
              testID="filter-condition-any"
            />
            {CONDITIONS_UP.map((condition) => (
              <Chip
                key={condition}
                icon={condition}
                // Short, so the choices fit in one row.
                label={t(
                  condition === 'new_sealed'
                    ? 'search.filters.sealed'
                    : `listings.condition.${condition}`,
                )}
                selected={value.minCondition === condition}
                onPress={() => set({ minCondition: condition })}
                className="grow"
                testID={`filter-condition-${condition}`}
              />
            ))}
          </Section>
          <Pressable
            accessibilityRole="button"
            onPress={() => onGenres(true)}
            className="min-h-[52px] flex-row items-center gap-2.5 rounded-card border-[3px] border-border bg-surface px-3 active:bg-surface-raised"
            testID="filter-genres-open"
          >
            <GameIcon name={value.genres[0] ?? 'rpg'} size={22} />
            <Text variant="subheading">{t('search.filters.genre')}</Text>
            <Text tone="secondary" numberOfLines={1} className="flex-1 text-end">
              {value.genres.length > 0
                ? value.genres.map((key) => t(`genres.${key}`)).join(', ')
                : t('search.filters.allGenres')}
            </Text>
            <Ionicons
              name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
              size={20}
              color={colors['text-secondary']}
            />
          </Pressable>
        </ScrollView>
      )}
      <View
        className="border-t-[3px] border-border bg-surface px-4 pt-3"
        style={{ paddingBottom: Math.max(12, insets.bottom) }}
      >
        <Button size="lg" label={show} onPress={onDone} testID="filters-done" />
      </View>
    </View>
  );
}
