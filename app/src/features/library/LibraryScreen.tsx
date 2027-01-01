import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import { libraryKey, PLATFORMS } from '@weloot/shared';

import {
  ActionSheet,
  Button,
  Card,
  CaseStrip,
  EmptyState,
  ErrorState,
  Text,
  useSave,
  IconButton,
} from '@/components';
import { coverUrl } from '@/features/catalog/igdbImages';
import { isCalled, StashSearch } from '@/features/stash/StashSearch';
import { isLive, MyListing } from '@/features/listings/MyListing';
import { useMyListings } from '@/features/listings/myListings';
import { useNews, waitingKey } from '@/features/news/news';
import { useWantToggle } from '@/features/wantlist/useWantToggle';
import { removeWant } from '@/features/wantlist/wantlistApi';
import { currentLanguage, formatNumber, isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

import { useLibrary, useOfferOwned, type OwnedGame } from './libraryApi';
import { ListedSwitch } from './ListedSwitch';
import { useOwned } from './useOwned';

const gotKey = (game: OwnedGame) => waitingKey(game.fromDeal ?? '', `got-${game.id}`);

/**
 * The stash → My library (#181, #233): everything the user has, what's listed first. Only they see the rest; one tap
 * offers a game. `managing` is a listing to open for changes; while it isn't the page in view (`open`), it asks nothing.
 */
export function LibraryScreen({
  uid,
  managing,
  offering,
  onOffered,
  open = true,
}: {
  uid: string;
  managing?: string;
  /** A game to list right away (its library key), from a push. `onOffered` once that's done. */
  offering?: string | undefined;
  onOffered?: () => void;
  open?: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const save = useSave();
  const library = useLibrary(uid);
  const mine = useMyListings(uid);
  const offer = useOfferOwned();
  const owned = useOwned(uid);
  const [query, setQuery] = useState('');
  const [showClosed, setShowClosed] = useState(false);
  const { wishFor } = useWantToggle();
  const ready = useNews((s) => s.ready);
  const asked = useNews((s) => s.noticed[uid]?.waiting);
  const noticeWaiting = useNews((s) => s.noticeWaiting);

  const loaded = library.status === 'ready' && mine.status === 'ready';
  const toOffer =
    loaded && offering
      ? library.games.find(
          (game) =>
            game.id === offering &&
            !mine.listings.some(
              (l) => isLive(l) && libraryKey(l.igdbGameId, l.platform) === offering,
            ),
        )
      : undefined;
  useEffect(() => {
    if (!loaded || !offering) return;
    onOffered?.();
    if (toOffer) offer(toOffer);
    // Once for each push, whatever changes here later.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, offering]);

  if (library.status === 'loading' || mine.status === 'loading')
    return <ActivityIndicator color={colors.primary} />;
  if (library.status === 'error' || mine.status === 'error')
    return <ErrorState title={t('library.loadFailed')} />;
  const live = mine.listings.filter(isLive);
  const closed = mine.listings.filter((listing) => !isLive(listing));
  const listed = new Set(live.map((l) => libraryKey(l.igdbGameId, l.platform)));
  // A listed game shows once, as its listing.
  const unlisted = library.games.filter((game) => !listed.has(game.id));
  // A game from a swap that's still wanted: asked about once.
  const arrived = library.games.find(
    (game) =>
      open &&
      ready &&
      game.fromDeal !== undefined &&
      !asked?.includes(gotKey(game)) &&
      wishFor(game.igdbGameId, game.platform),
  );
  const got = arrived && wishFor(arrived.igdbGameId, arrived.platform);
  const closeGot = () => {
    if (arrived) noticeWaiting(uid, gotKey(arrived));
  };
  const arrivedAsk = (
    <ActionSheet
      sheet={
        got
          ? {
              title: t('library.got', { title: isolate(got.gameTitle) }),
              body: t('library.gotBody'),
              cancel: t('library.gotKeep'),
              actions: [
                {
                  label: t('library.gotRemove'),
                  icon: 'checkmark-circle-outline',
                  onPress: () => {
                    save(() => removeWant(uid, got.id), t('wantlist.errors.saveFailed'));
                  },
                  testID: 'got-remove-want',
                },
              ],
            }
          : null
      }
      onClose={closeGot}
    />
  );
  const history =
    closed.length > 0 ? (
      <View className="gap-3">
        <Button
          variant="ghost"
          label={t('library.closed', { n: formatNumber(closed.length, currentLanguage()) })}
          onPress={() => setShowClosed(!showClosed)}
          testID="closed-listings"
        />
        {showClosed ? closed.map((l) => <MyListing key={l.id} listing={l} />) : null}
      </View>
    ) : null;
  if (live.length + unlisted.length === 0) {
    return (
      <>
        <EmptyState
          title={t('library.emptyTitle')}
          primaryAction={{
            label: t('library.add'),
            onPress: () =>
              router.push({ pathname: '/add', params: { to: 'library', from: 'stash' } }),
          }}
          secondaryAction={{
            label: t('quickMatch.title'),
            onPress: () => router.dismissTo('/matches'),
          }}
          testID="library-empty"
        />
        {history}
        {arrivedAsk}
      </>
    );
  }
  const shownLive = live.filter((listing) => isCalled(listing.gameTitle, query));
  const shownOwned = unlisted.filter((game) => isCalled(game.gameTitle, query));
  return (
    <View className="gap-3" testID="library">
      <StashSearch
        count={live.length + unlisted.length}
        query={query}
        onQuery={setQuery}
        testID="library-search"
      />
      {shownLive.length + shownOwned.length === 0 ? (
        <Text tone="secondary">{t('stash.notFound')}</Text>
      ) : null}
      {shownLive.map((listing) => (
        <MyListing key={listing.id} listing={listing} managing={listing.id === managing} />
      ))}
      {shownOwned.map((game) => (
        <Card key={game.id} className="flex-row items-center gap-3 p-3" testID={`owned-${game.id}`}>
          <View className="h-[104px] w-16 overflow-hidden rounded-[10px] bg-surface-raised">
            <CaseStrip label={PLATFORMS[game.platform].label} />
            {game.coverImageId ? (
              <Image
                source={coverUrl(game.coverImageId, 'cover_big')}
                style={{ width: '100%', flex: 1 }}
                contentFit="cover"
              />
            ) : null}
          </View>
          <View className="flex-1 gap-2">
            <View>
              <Text className="font-medium" numberOfLines={2}>
                {game.gameTitle}
              </Text>
              {/* Asks how to list it; the switch turns on once it's published. */}
              <ListedSwitch
                title={game.gameTitle}
                on={false}
                onChange={() => offer(game)}
                testID={`list-${game.id}`}
              />
            </View>
            <View className="flex-row gap-2">
              <IconButton
                sign="remove"
                label={t('library.remove')}
                onPress={() => owned.remove(game)}
                testID={`owned-remove-${game.id}`}
              />
            </View>
          </View>
        </Card>
      ))}
      {query ? null : history}
      {arrivedAsk}
    </View>
  );
}
