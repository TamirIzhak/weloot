import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { PLATFORMS, type ListingFilters, type PlatformKey } from '@weloot/shared';

import { Button, Chip, EmptyState, Skeleton, Text } from '@/components';
import { useNotifyMe } from '@/features/alerts/useNotifyMe';
import { Shelf } from '@/features/home/cards';
import type { ListingTileData } from '@/features/listings/grid/ListingTile';
import { useWantToggle } from '@/features/wantlist/useWantToggle';
import { WantChest } from '@/features/wantlist/WantChest';
import { currentLanguage, formatNumber } from '@/i18n';
import { useTabBarInset } from '@/navigation/TabBarVisibility';

import { toTile } from './searchFilters';
import { GameChips, SuggestedGames } from './SuggestedGames';
import { useEmptySuggestions } from './useEmptySuggestions';
import type { SearchArea } from './useListingSearch';
import { useViewer } from './useViewer';

/**
 * A search that found nothing (PRD W4 "never a dead end", #48), in the PRD's order, real data only: the game with
 * "Add to my stash", titles that may have been meant, the same game on other consoles, how many results wider
 * filters would give, similar games that are listed, then anything else that is, nearest first. With nothing listed at
 * all, it suggests games to search for: the screen is never empty.
 */
export function EmptySearch({
  query,
  filters,
  area,
  onPlatform,
  onRadius,
  onClearFilters,
  onSearch,
}: {
  query: string;
  filters: ListingFilters;
  area: SearchArea | null;
  onPlatform: (platform: PlatformKey) => void;
  onRadius: (radiusKm: number | null) => void;
  onClearFilters: () => void;
  onSearch: (query: string) => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const language = currentLanguage();
  const bottomInset = useTabBarInset();
  const want = useWantToggle();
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
    />
  );
  const notify = useNotifyMe();
  const viewer = useViewer();
  const suggestions = useEmptySuggestions({ query, filters, area });

  if (!suggestions) {
    return (
      <View className="gap-3 px-4" testID="search-empty-loading">
        <Skeleton className="h-24 w-full rounded-card" />
        <Skeleton className="h-40 w-full rounded-card" />
      </View>
    );
  }

  const { game, didYouMean, otherPlatforms, similar, available, wider, unfiltered } = suggestions;
  const n = (value: number) => formatNumber(value, language);
  // A game is wanted for one console or for any.
  const consoles = filters.platforms ?? filters.playableOn ?? [];
  const wantPlatform = consoles.length === 1 ? consoles[0] : undefined;
  const wanted = game ? want.isWanted(Number(game.objectID), wantPlatform) : false;
  const notifying = game ? notify.isOn(Number(game.objectID), wantPlatform) : false;
  const hasRelaxed = wider !== null || unfiltered > 0;
  const hasSuggestion =
    game !== null || otherPlatforms.length > 0 || similar.length > 0 || hasRelaxed;

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerClassName="gap-6"
      contentContainerStyle={{ paddingBottom: bottomInset }}
      testID="search-empty"
    >
      <View className="gap-3 px-4">
        <Text variant="heading">
          {game ? t('search.empty.noOneHas', { title: game.title }) : t('search.empty.title')}
        </Text>
        <Text tone="secondary">{t(game ? 'search.empty.noOneHasBody' : 'search.empty.body')}</Text>
        {game ? (
          <Button
            variant={notifying ? 'secondary' : 'primary'}
            label={t(notifying ? 'alerts.on' : 'alerts.notifyMe')}
            onPress={() =>
              notify.toggle({
                igdbGameId: Number(game.objectID),
                ...(wantPlatform ? { platform: wantPlatform } : {}),
                gameTitle: game.title,
                radiusKm: area?.radiusKm ?? viewer.radiusKm,
                ...(area && area.radiusKm !== null
                  ? { center: { lat: area.lat, lng: area.lng } }
                  : {}),
              })
            }
            testID="empty-notify"
          />
        ) : null}
        {game ? (
          <Button
            variant="secondary"
            label={t(wanted ? 'search.empty.inStash' : 'search.empty.toStash')}
            onPress={() =>
              want.toggle({
                igdbGameId: Number(game.objectID),
                ...(wantPlatform ? { platform: wantPlatform } : {}),
                gameTitle: game.title,
              })
            }
            testID="empty-want"
          />
        ) : null}
      </View>

      {didYouMean.length > 0 ? (
        <View className="px-4">
          <GameChips
            title={t('search.empty.didYouMean')}
            games={didYouMean}
            onSearch={onSearch}
            testID="empty-did-you-mean"
          />
        </View>
      ) : null}

      {otherPlatforms.length > 0 ? (
        <View className="gap-2 px-4" testID="empty-other-platforms">
          <Text variant="label" tone="secondary">
            {t('search.empty.otherPlatforms')}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {otherPlatforms.map(({ platform, count }) => (
              <Chip
                key={platform}
                label={t('search.empty.platformCount', {
                  platform: PLATFORMS[platform].label,
                  count: n(count),
                })}
                onPress={() => onPlatform(platform)}
                testID={`empty-platform-${platform}`}
              />
            ))}
          </View>
        </View>
      ) : null}

      <View className="gap-2 px-4">
        {wider ? (
          <Button
            variant="secondary"
            label={
              wider.radiusKm === null
                ? t('search.empty.widerAnywhere', { count: n(wider.count) })
                : t('search.empty.wider', { count: n(wider.count), km: n(wider.radiusKm) })
            }
            onPress={() => onRadius(wider.radiusKm)}
            testID="empty-wider"
          />
        ) : null}
        {unfiltered > 0 ? (
          <Button
            variant="secondary"
            label={t('search.empty.unfiltered', { count: n(unfiltered) })}
            onPress={onClearFilters}
            testID="empty-unfiltered"
          />
        ) : null}
        {!hasSuggestion ? (
          <EmptyState
            title={t('search.empty.nothingYet')}
            primaryAction={
              area
                ? { label: t('search.empty.everywhere'), onPress: () => onRadius(null) }
                : {
                    label: t('search.empty.chooseLocation'),
                    onPress: () => router.push('/location'),
                  }
            }
            secondaryAction={{ label: t('home.listGame'), onPress: () => router.push('/add') }}
            testID="empty-fallback"
          />
        ) : null}
      </View>

      {similar.length > 0 ? (
        <Shelf
          title={t('search.empty.similar')}
          items={similar.map((hit) => toTile(hit, area, language))}
          onPressItem={(item) =>
            router.push({ pathname: '/listings/[id]', params: { id: item.id } })
          }
          renderChest={chest}
          testID="empty-similar"
        />
      ) : null}

      {available.length > 0 ? (
        <Shelf
          title={t(area ? 'search.empty.availableNear' : 'search.empty.available')}
          items={available.map((hit) => toTile(hit, area, language))}
          onPressItem={(item) =>
            router.push({ pathname: '/listings/[id]', params: { id: item.id } })
          }
          renderChest={chest}
          testID="empty-available"
        />
      ) : null}

      {similar.length === 0 && available.length === 0 && didYouMean.length === 0 ? (
        <View className="px-4">
          <SuggestedGames onSearch={onSearch} />
        </View>
      ) : null}
    </ScrollView>
  );
}
