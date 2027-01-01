import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { PLATFORMS, type ListingFilters, type PlatformKey } from '@weloot/shared';

import { Button, Chip, Skeleton, Text } from '@/components';
import { GameCoverRow } from '@/features/catalog/GameCovers';
import { useNotifyMe } from '@/features/alerts/useNotifyMe';
import { useWantToggle } from '@/features/wantlist/useWantToggle';
import { currentLanguage, formatNumber, isolate } from '@/i18n';

import type { EmptySuggestions } from './useEmptySuggestions';
import type { SearchArea } from './useListingSearch';
import { useViewer } from './useViewer';

/**
 * What a search that found nothing says (PRD W4 "never a dead end", #48), above the other listings: one message, what
 * to do about it, and at most two short rows of ways on. Real counts only.
 */
export function NothingFound({
  query,
  filters,
  area,
  suggestions,
  onPlatform,
  onRadius,
  onClearFilters,
  onSearch,
}: {
  query: string;
  filters: ListingFilters;
  area: SearchArea | null;
  /** `null` while loading. */
  suggestions: EmptySuggestions | null;
  onPlatform: (platform: PlatformKey) => void;
  onRadius: (radiusKm: number | null) => void;
  onClearFilters: () => void;
  onSearch: (query: string) => void;
}) {
  const { t } = useTranslation();
  const language = currentLanguage();
  const want = useWantToggle();
  const notify = useNotifyMe();
  const viewer = useViewer();

  if (!suggestions) return <Skeleton className="h-24 w-full rounded-card" />;

  const { game, didYouMean, otherPlatforms, wider, unfiltered } = suggestions;
  const n = (value: number) => formatNumber(value, language);
  // A game is wanted for one console or for any.
  const consoles = filters.platforms ?? filters.playableOn ?? [];
  const wantPlatform = consoles.length === 1 ? consoles[0] : undefined;
  const wanted = game ? want.isWanted(Number(game.objectID), wantPlatform) : false;
  const notifying = game ? notify.isOn(Number(game.objectID), wantPlatform) : false;
  const text = query.trim();

  return (
    <View className="gap-4 pb-1" testID="search-empty">
      <View className="gap-1.5">
        <Text variant="heading">
          {game
            ? t('search.empty.noOneHas', { title: isolate(game.title) })
            : text
              ? t('search.empty.title', { query: isolate(text) })
              : t('search.empty.titleFilters')}
        </Text>
        {game ? <Text tone="secondary">{t('search.empty.noOneHasBody')}</Text> : null}
      </View>
      {game ? (
        <View className="gap-2">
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
        </View>
      ) : null}

      {didYouMean.length > 0 ? (
        <View className="gap-2">
          <Text variant="label" tone="secondary">
            {t('search.empty.didYouMean')}
          </Text>
          <GameCoverRow
            games={didYouMean.map((meant) => ({
              key: meant.title,
              igdbGameId: Number(meant.objectID),
              gameTitle: meant.title,
              coverImageId: meant.coverImageId,
            }))}
            onToggle={onSearch}
            testID="empty-did-you-mean"
          />
        </View>
      ) : null}

      {otherPlatforms.length > 0 || wider || unfiltered > 0 ? (
        <View className="gap-2" testID="empty-change">
          <Text variant="label" tone="secondary">
            {t('search.empty.change')}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {unfiltered > 0 ? (
              <Chip
                label={t('search.empty.unfiltered', { count: n(unfiltered) })}
                onPress={onClearFilters}
                testID="empty-unfiltered"
              />
            ) : null}
            {wider ? (
              <Chip
                label={
                  wider.radiusKm === null
                    ? t('search.empty.widerAnywhere', { count: n(wider.count) })
                    : t('search.empty.wider', { count: n(wider.count), km: n(wider.radiusKm) })
                }
                onPress={() => onRadius(wider.radiusKm)}
                testID="empty-wider"
              />
            ) : null}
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
    </View>
  );
}
