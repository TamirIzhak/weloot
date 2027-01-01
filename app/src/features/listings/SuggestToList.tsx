import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { PLATFORMS } from '@weloot/shared';

import { GameIcon, mediumIcon, Text } from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { coverUrl } from '@/features/catalog/igdbImages';
import { useLibrary, useOfferOwned, type OwnedGame } from '@/features/library/libraryApi';
import { useBrowsingLocation } from '@/features/location/browsingLocation';
import { GameCoverRow } from '@/features/catalog/GameCovers';
import { SuggestedGames } from '@/features/search/SuggestedGames';
import { usePopularGames } from '@/features/search/usePopularGames';
import { colors } from '@/theme/tokens';

import { useMyListings } from './myListings';

/** Games from the library offered at once. */
const LIBRARY_MAX = 8;
/** With this many to pick from, the library is enough. */
const LIBRARY_ENOUGH = 4;

/**
 * "Which game?" before anything is typed (#204): games from the user's library that aren't listed yet, a tap away from
 * the form (game and console are known), then titles to search for.
 */
export function SuggestToList({ onSearch }: { onSearch: (title: string) => void }) {
  const auth = useAuth();
  return auth.status === 'signedIn' ? (
    <FromLibrary uid={auth.user.uid} onSearch={onSearch} />
  ) : (
    <Popular onSearch={onSearch} />
  );
}

function FromLibrary({ uid, onSearch }: { uid: string; onSearch: (title: string) => void }) {
  const { t } = useTranslation();
  const library = useLibrary(uid);
  const mine = useMyListings(uid);
  const offer = useOfferOwned();
  if (library.status === 'loading' || mine.status === 'loading') return null;
  const listed = new Set(
    (mine.status === 'ready' ? mine.listings : [])
      .filter((l) => l.status === 'active')
      .map((l) => `${l.igdbGameId}_${l.platform}`),
  );
  const games = (library.status === 'ready' ? library.games : [])
    .filter((game) => !listed.has(`${game.igdbGameId}_${game.platform}`))
    .slice(0, LIBRARY_MAX);
  return (
    <View className="gap-5">
      {games.length > 0 ? (
        <View className="gap-2" testID="suggest-library">
          <Text variant="label" tone="secondary">
            {t('listings.identify.fromLibrary')}
          </Text>
          <View className="overflow-hidden rounded-card bg-surface">
            {games.map((game, i) => (
              <Owned key={game.id} game={game} first={i === 0} onPress={() => offer(game)} />
            ))}
          </View>
        </View>
      ) : null}
      {games.length < LIBRARY_ENOUGH ? <Popular onSearch={onSearch} /> : null}
    </View>
  );
}

function Owned({ game, first, onPress }: { game: OwnedGame; first: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${game.gameTitle}, ${PLATFORMS[game.platform].label}`}
      onPress={onPress}
      className={`flex-row items-center gap-3 px-3 py-2.5 active:bg-surface-raised ${
        first ? '' : 'border-t border-border'
      }`}
      testID={`suggest-${game.id}`}
    >
      <View className="h-16 w-12 items-center justify-center overflow-hidden rounded-button bg-surface-raised">
        {game.coverImageId ? (
          <Image
            source={coverUrl(game.coverImageId, 'cover_small')}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
          />
        ) : (
          <GameIcon name={mediumIcon(game.platform)} size={24} color={colors['text-muted']} />
        )}
      </View>
      <View className="flex-1">
        <Text className="font-medium" numberOfLines={2}>
          {game.gameTitle}
        </Text>
        <Text variant="caption" tone="secondary">
          {PLATFORMS[game.platform].label}
        </Text>
      </View>
    </Pressable>
  );
}

/** What people near here list most, or well-known games while there's little to go by. */
export function Popular({ onSearch }: { onSearch: (title: string) => void }) {
  const { t } = useTranslation();
  const from = useBrowsingLocation((s) => s.location);
  const popular = usePopularGames(from ? { lat: from.lat, lng: from.lng, radiusKm: null } : null);
  if (popular === null) return null;
  return popular.length > 0 ? (
    <View className="gap-2">
      <Text variant="label" tone="secondary">
        {t('listings.identify.popular')}
      </Text>
      <GameCoverRow
        games={popular.map(({ title, igdbGameId, coverImageId }) => ({
          key: title,
          gameTitle: title,
          igdbGameId,
          coverImageId,
        }))}
        onToggle={onSearch}
        testID="suggest-popular"
      />
    </View>
  ) : (
    <SuggestedGames onSearch={onSearch} />
  );
}
