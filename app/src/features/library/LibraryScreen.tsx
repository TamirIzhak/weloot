import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { libraryKey } from '@weloot/shared';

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
  LoadingRows,
} from '@/components';
import { coverUrl } from '@/features/catalog/igdbImages';
import { StashGroups, type StashGroup } from '@/features/stash/StashGroups';
import { isCalled, StashSearch } from '@/features/stash/StashSearch';
import { isLive, isSeen, MyListing } from '@/features/listings/MyListing';
import { useMyListings } from '@/features/listings/myListings';
import type { Listing } from '@/features/listings/useListing';
import { useNews, waitingKey } from '@/features/news/news';
import { useWantToggle } from '@/features/wantlist/useWantToggle';
import { removeWant } from '@/features/wantlist/wantlistApi';
import { currentLanguage, formatNumber, isolate } from '@/i18n';

import { useLibrary, useOfferOwned, type OwnedGame } from './libraryApi';
import { ListedSwitch } from './ListedSwitch';
import { useOwned } from './useOwned';

/** The user's listings that are still theirs, and what they have besides: a listed game is there once. */
export function splitLibrary(games: readonly OwnedGame[], listings: readonly Listing[]) {
  const live = listings.filter(isLive);
  const listed = new Set(live.map((l) => libraryKey(l.igdbGameId, l.platform)));
  return { live, unlisted: games.filter((game) => !listed.has(game.id)) };
}

const gotKey = (game: OwnedGame) => waitingKey(game.fromDeal ?? '', `got-${game.id}`);

/**
 * The stash → My library (#181, #233): everything the user has, what's listed first and lit up. Only they see the rest; one
 * tap offers a game. `managing` is a listing to open for changes; while it isn't the page in view (`open`), it asks nothing.
 */
export function LibraryScreen({
  uid,
  managing,
  offering,
  onOffered,
  open = true,
  limit = Infinity,
}: {
  uid: string;
  managing?: string;
  /** A game to list right away (its library key), from a push. `onOffered` once that's done. */
  offering?: string | undefined;
  onOffered?: () => void;
  open?: boolean;
  /** How many games to draw: more as the page is scrolled. */
  limit?: number;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const save = useSave();
  const library = useLibrary(uid);
  const mine = useMyListings(uid);
  const offer = useOfferOwned();
  const owned = useOwned(uid);
  const [query, setQuery] = useState('');
  const [asks, setAsks] = useState<StashGroup>('all');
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

  if (library.status === 'loading' || mine.status === 'loading') return <LoadingRows />;
  if (library.status === 'error' || mine.status === 'error')
    return <ErrorState title={t('library.loadFailed')} />;
  const closed = mine.listings.filter((listing) => !isLive(listing));
  const { live, unlisted } = splitLibrary(library.games, mine.listings);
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
          testID="library-empty"
        />
        {history}
        {arrivedAsk}
      </>
    );
  }
  const seen = live.filter(isSeen).length;
  const counts = {
    all: live.length + unlisted.length,
    lit: seen,
    dark: live.length - seen + unlisted.length,
  };
  // The last one of a group was listed or hidden: back to all of them.
  const group = counts[asks] > 0 ? asks : 'all';
  const foundLive = live.filter(
    (listing) =>
      isCalled(listing.gameTitle, query) &&
      (group === 'all' || isSeen(listing) === (group === 'lit')),
  );
  // The one they came to change is drawn however long the list is.
  const shownLive = [
    ...foundLive.filter((listing) => listing.id === managing),
    ...foundLive.filter((listing) => listing.id !== managing),
  ].slice(0, limit);
  const foundOwned =
    group === 'lit' ? [] : unlisted.filter((game) => isCalled(game.gameTitle, query));
  const shownOwned = foundOwned.slice(0, Math.max(0, limit - shownLive.length));
  const allDrawn = shownLive.length + shownOwned.length === foundLive.length + foundOwned.length;
  return (
    <View className="gap-3" testID="library">
      <StashGroups
        counts={counts}
        labels={{ lit: t('library.groupListed'), dark: t('library.groupUnlisted') }}
        open={group}
        onOpen={setAsks}
        testID="library-group"
      />
      <StashSearch query={query} onQuery={setQuery} testID="library-search" />
      {shownLive.length + shownOwned.length === 0 ? (
        <Text tone="secondary">{t('stash.notFound')}</Text>
      ) : null}
      {shownLive.map((listing) => (
        <MyListing key={listing.id} listing={listing} managing={listing.id === managing} />
      ))}
      {shownOwned.map((game) => (
        <Card key={game.id} className="flex-row items-center gap-3 p-3" testID={`owned-${game.id}`}>
          <View className="h-[80px] w-[52px] overflow-hidden rounded-[10px] bg-surface-raised opacity-60">
            <CaseStrip platform={game.platform} />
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
      {query || group !== 'all' || !allDrawn ? null : history}
      {arrivedAsk}
    </View>
  );
}
