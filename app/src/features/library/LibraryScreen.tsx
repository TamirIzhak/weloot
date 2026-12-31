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
  ConsoleName,
  EmptyState,
  ErrorState,
  Text,
  useToast,
} from '@/components';
import { GameSearchModal } from '@/features/catalog/GameSearchModal';
import { coverUrl } from '@/features/catalog/igdbImages';
import { isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

import { addOwned, removeOwned, useLibrary, useOfferOwned, type OwnedGame } from './libraryApi';

/** Profile → My stash (#181): the games the user has. Only they see it; one tap offers a game for swap. */
export function LibraryScreen({ uid }: { uid: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const library = useLibrary(uid);
  const offer = useOfferOwned();
  const [removing, setRemoving] = useState<OwnedGame | null>(null);
  const [searching, setSearching] = useState(false);
  /** Chosen, but on which console? */
  const [adding, setAdding] = useState<GameRecord | null>(null);

  if (library.status === 'loading') return <ActivityIndicator color={colors.primary} />;
  if (library.status === 'error') return <ErrorState title={t('library.loadFailed')} />;
  const add = (game: GameRecord, platform: PlatformKey) => {
    const igdbGameId = Number(game.objectID);
    // One that's there keeps its place.
    if (library.games.some((owned) => owned.id === libraryKey(igdbGameId, platform))) {
      toast.show(t('library.already', { title: game.title }));
      return;
    }
    addOwned(uid, {
      igdbGameId,
      platform,
      gameTitle: game.title,
      coverImageId: game.coverImageId,
    }).then(
      () => toast.show(t('quickMatch.said.have', { title: game.title }), 'success'),
      () => toast.show(t('library.saveFailed'), 'error'),
    );
  };
  const adder = (
    <>
      <GameSearchModal
        visible={searching}
        title={t('library.which')}
        onSelect={(game) => {
          setSearching(false);
          const [only, ...others] = game.platforms;
          if (only && others.length === 0) add(game, only);
          else setAdding(game);
        }}
        onClose={() => setSearching(false)}
        testID="owned-search"
      />
      <ActionSheet
        sheet={
          adding && {
            title: t('library.whichConsole', { title: isolate(adding.title) }),
            actions: adding.platforms.map((key) => ({
              label: PLATFORMS[key].label,
              icon: 'game-controller-outline',
              onPress: () => add(adding, key),
              testID: `owned-on-${key}`,
            })),
          }
        }
        onClose={() => setAdding(null)}
      />
    </>
  );
  if (library.games.length === 0) {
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
        {adder}
      </>
    );
  }
  return (
    <View className="gap-3" testID="library">
      <Button
        variant="secondary"
        label={t('library.add')}
        onPress={() => setSearching(true)}
        testID="owned-add"
      />
      <Text tone="secondary">{t('library.private')}</Text>
      {library.games.map((game) => (
        <Card key={game.id} className="flex-row items-center gap-3 p-3" testID={`owned-${game.id}`}>
          <View className="h-[88px] w-16 overflow-hidden rounded-[10px] bg-surface-raised">
            {game.coverImageId ? (
              <Image
                source={coverUrl(game.coverImageId, 'cover_big')}
                style={{ width: '100%', height: '100%' }}
                contentFit="cover"
              />
            ) : null}
          </View>
          <View className="flex-1 gap-2">
            <View>
              <Text className="font-medium" numberOfLines={2}>
                {game.gameTitle}
              </Text>
              <ConsoleName label={PLATFORMS[game.platform].label} />
            </View>
            <View className="flex-row gap-2">
              <Button
                label={t('library.offer')}
                onPress={() => offer(game)}
                className="flex-1"
                testID={`owned-offer-${game.id}`}
              />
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
                  removeOwned(uid, removing.id).catch(() =>
                    toast.show(t('library.saveFailed'), 'error'),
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
