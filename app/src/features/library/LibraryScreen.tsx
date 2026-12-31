import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import { libraryKey, PLATFORMS, type GameRecord, type PlatformKey } from '@weloot/shared';

import {
  ActionSheet,
  Button,
  Card,
  CaseStrip,
  EmptyState,
  ErrorState,
  Text,
  useSave,
  useToast,
} from '@/components';
import { PickGame } from '@/features/catalog/PickGame';
import { coverUrl } from '@/features/catalog/igdbImages';
import { isLive, MyListing } from '@/features/listings/MyListing';
import { useMyListings } from '@/features/listings/myListings';
import { useNews, waitingKey } from '@/features/news/news';
import { useWantToggle } from '@/features/wantlist/useWantToggle';
import { removeWant, type Want } from '@/features/wantlist/wantlistApi';
import { currentLanguage, formatNumber, isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

import { addOwned, removeOwned, useLibrary, useOfferOwned, type OwnedGame } from './libraryApi';
import { ListedSwitch } from './ListedSwitch';
import { StashActions } from './StashActions';

const gotKey = (game: OwnedGame) => waitingKey(game.fromDeal ?? '', `got-${game.id}`);

/**
 * The stash → My library (#181, #233): everything the user has, what's listed first. Only they see the rest; one tap
 * offers a game. `managing` is a listing to open for changes.
 */
export function LibraryScreen({ uid, managing }: { uid: string; managing?: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const save = useSave();
  const library = useLibrary(uid);
  const mine = useMyListings(uid);
  const offer = useOfferOwned();
  const [removing, setRemoving] = useState<OwnedGame | null>(null);
  const [searching, setSearching] = useState(false);
  /** It arrived, and is still wanted: the wish. */
  const [added, setAdded] = useState<Want | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const { wishFor } = useWantToggle();
  const ready = useNews((s) => s.ready);
  const asked = useNews((s) => s.noticed[uid]?.waiting);
  const noticeWaiting = useNews((s) => s.noticeWaiting);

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
      ready &&
      game.fromDeal !== undefined &&
      !asked?.includes(gotKey(game)) &&
      wishFor(game.igdbGameId, game.platform),
  );
  const got = added ?? (arrived && wishFor(arrived.igdbGameId, arrived.platform)) ?? null;
  const closeGot = () => {
    if (added) setAdded(null);
    else if (arrived) noticeWaiting(uid, gotKey(arrived));
  };
  const add = (game: GameRecord, platform: PlatformKey | undefined) => {
    if (!platform) return;
    const igdbGameId = Number(game.objectID);
    // One that's there keeps its place.
    const key = libraryKey(igdbGameId, platform);
    if (listed.has(key) || library.games.some((owned) => owned.id === key)) {
      toast.show(t('library.already'), 'info', { title: game.title });
      return;
    }
    save(
      () =>
        addOwned(uid, {
          igdbGameId,
          platform,
          gameTitle: game.title,
          coverImageId: game.coverImageId,
        }),
      t('library.saveFailed'),
      () => {
        const wish = wishFor(igdbGameId, platform);
        if (wish) setAdded(wish);
        else
          toast.show(t('library.added'), 'success', {
            title: game.title,
            undo: () => save(() => removeOwned(uid, key), t('library.saveFailed')),
          });
      },
    );
  };
  const adder = (
    <>
      <PickGame
        visible={searching}
        title={t('library.which')}
        onPick={add}
        onClose={() => setSearching(false)}
        testID="owned"
      />
      <ActionSheet
        sheet={
          got && {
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
        }
        onClose={closeGot}
      />
    </>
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
          body={t('library.emptyBody')}
          primaryAction={{ label: t('library.add'), onPress: () => setSearching(true) }}
          secondaryAction={{
            label: t('quickMatch.title'),
            onPress: () => router.push('/quick-match'),
          }}
          testID="library-empty"
        />
        {history}
        {adder}
      </>
    );
  }
  return (
    <View className="gap-3" testID="library">
      <StashActions onAdd={() => setSearching(true)} addTestID="owned-add" />
      {live.map((listing) => (
        <MyListing key={listing.id} listing={listing} managing={listing.id === managing} />
      ))}
      {unlisted.map((game) => (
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
              {/* Listing it takes its condition and area: the form opens, and the switch turns on once it's published. */}
              <ListedSwitch
                title={game.gameTitle}
                on={false}
                onChange={() => offer(game)}
                testID={`list-${game.id}`}
              />
            </View>
            <View className="flex-row gap-2">
              <Button
                variant="secondary"
                label={t('library.remove')}
                onPress={() => setRemoving(game)}
                testID={`owned-remove-${game.id}`}
              />
            </View>
          </View>
        </Card>
      ))}
      {history}
      {adder}
      {removing ? (
        <ActionSheet
          sheet={{
            title: t('library.removeAsk', { title: isolate(removing.gameTitle) }),
            body: t('library.removeHint'),
            actions: [
              {
                label: t('library.remove'),
                icon: 'trash-outline',
                danger: true,
                onPress: () => {
                  save(
                    () => removeOwned(uid, removing.id),
                    t('library.saveFailed'),
                    () =>
                      toast.show(t('library.removed'), 'success', {
                        title: removing.gameTitle,
                        undo: () => save(() => addOwned(uid, removing), t('library.saveFailed')),
                      }),
                  );
                },
                testID: 'owned-remove-confirm',
              },
            ],
          }}
          onClose={() => setRemoving(null)}
        />
      ) : null}
    </View>
  );
}
