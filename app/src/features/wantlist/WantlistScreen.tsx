import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { PLATFORMS } from '@weloot/shared';

import {
  Card,
  Chip,
  CaseStrip,
  EmptyState,
  ErrorState,
  GameIcon,
  Text,
  IconButton,
} from '@/components';
import { coverUrl } from '@/features/catalog/igdbImages';
import { isCalled, StashSearch } from '@/features/stash/StashSearch';
import { shareDomain, shareWantlist } from '@/features/share/share';
import { colors } from '@/theme/tokens';

import { CopiesLine } from './CopiesLine';
import { useCovers } from './useCovers';
import { useWantedCopies } from './useWantedCopies';
import { useWantToggle } from './useWantToggle';
import { WantButton } from './WantButton';
import { useWantlist } from './wantlistApi';

/**
 * The stash → Wanted (PRD W3, #20): the games the user is looking for, newest first. Matches (#21) and alerts
 * (#49) work from this list. Games are added here, from search results and from game pages.
 */
export function WantlistScreen({ uid }: { uid: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const state = useWantlist(uid);
  const want = useWantToggle();
  const [query, setQuery] = useState('');
  const covers = useCovers(
    state.status === 'ready' ? state.items.map((item) => item.igdbGameId) : [],
  );
  const { near, copies } = useWantedCopies(state.status === 'ready' ? state.items : []);

  if (state.status === 'loading') return <ActivityIndicator color={colors.primary} />;
  if (state.status === 'error') return <ErrorState title={t('wantlist.loadFailed')} />;
  if (state.items.length === 0) {
    return (
      <>
        <EmptyState
          title={t('wantlist.emptyTitle')}
          primaryAction={{
            label: t('library.add'),
            onPress: () =>
              router.push({ pathname: '/add', params: { to: 'wantlist', from: 'stash' } }),
          }}
          secondaryAction={{
            label: t('quickMatch.title'),
            onPress: () => router.dismissTo('/matches'),
          }}
          testID="wantlist-empty"
        />
      </>
    );
  }
  const shown = state.items.filter((item) => isCalled(item.gameTitle, query));
  return (
    <View className="gap-3" testID="wantlist">
      <StashSearch
        count={state.items.length}
        query={query}
        onQuery={setQuery}
        testID="wantlist-search"
      />
      {shown.length === 0 ? <Text tone="secondary">{t('stash.notFound')}</Text> : null}
      {shown.map((item) => {
        const cover = covers[item.igdbGameId];
        return (
          <Card key={item.id} className="gap-2 p-3" testID={`want-item-${item.id}`}>
            <View className="flex-row items-center gap-3">
              <View className="h-[104px] w-16 overflow-hidden rounded-[10px] bg-surface-raised">
                {item.platform ? <CaseStrip label={PLATFORMS[item.platform].label} /> : null}
                {cover ? (
                  <Image
                    source={coverUrl(cover, 'cover_big')}
                    style={{ width: '100%', flex: 1 }}
                    contentFit="cover"
                    testID={`want-cover-${item.id}`}
                  />
                ) : (
                  <View className="flex-1 items-center justify-center">
                    <GameIcon name="disc" size={26} color={colors['text-muted']} />
                  </View>
                )}
              </View>
              <View className="flex-1 gap-1.5">
                <Text className="font-medium" numberOfLines={2}>
                  {item.gameTitle}
                </Text>
                {item.platform ? null : <Chip label={t('wantlist.anyConsole')} />}
                {copies ? (
                  <CopiesLine want={item} copies={copies.get(item.id)} near={near} />
                ) : null}
              </View>
              <View className="self-start">
                <WantButton
                  wanted
                  title={item.gameTitle}
                  onPress={() => want.remove(uid, item)}
                  testID={`want-remove-${item.id}`}
                />
              </View>
            </View>
          </Card>
        );
      })}
      <IconButton
        sign="share"
        className="self-center"
        label={t('share.wantlist')}
        onPress={() =>
          void shareWantlist(
            t('share.wantlistText', {
              games: state.items
                .map((item) =>
                  item.platform
                    ? `${item.gameTitle} (${PLATFORMS[item.platform].label})`
                    : item.gameTitle,
                )
                .join(', '),
              link: `https://${shareDomain()}`,
            }),
          )
        }
        testID="wantlist-share"
      />
    </View>
  );
}
