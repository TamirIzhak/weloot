import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import { PLATFORMS } from '@weloot/shared';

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
import { coverUrl } from '@/features/catalog/igdbImages';
import { isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

import { removeOwned, useLibrary, useOfferOwned, type OwnedGame } from './libraryApi';

/** Profile → My library (#181): the games the user has. Only they see it; one tap offers a game for swap. */
export function LibraryScreen({ uid }: { uid: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const library = useLibrary(uid);
  const offer = useOfferOwned();
  const [removing, setRemoving] = useState<OwnedGame | null>(null);

  if (library.status === 'loading') return <ActivityIndicator color={colors.primary} />;
  if (library.status === 'error') return <ErrorState title={t('library.loadFailed')} />;
  if (library.games.length === 0) {
    return (
      <EmptyState
        title={t('library.emptyTitle')}
        body={t('library.emptyBody')}
        primaryAction={{ label: t('quickMatch.title'), onPress: () => router.push('/quick-match') }}
        testID="library-empty"
      />
    );
  }
  return (
    <View className="gap-3" testID="library">
      <Text tone="secondary">{t('library.private')}</Text>
      {library.games.map((game) => (
        <Card
          key={game.id}
          className="flex-row items-center gap-3 p-3"
          testID={`owned-${game.id}`}
        >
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
