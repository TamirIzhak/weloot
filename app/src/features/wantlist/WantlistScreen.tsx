import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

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
  Sign,
  LoadingRows,
} from '@/components';
import { coverUrl } from '@/features/catalog/igdbImages';
import { StashGroups, type StashGroup } from '@/features/stash/StashGroups';
import { isCalled, StashSearch } from '@/features/stash/StashSearch';
import { shareDomain, shareWantlist } from '@/features/share/share';
import { useMatchFeed } from '@/features/home/feeds';
import { useOpenSwaps, type Swap } from '@/features/matches/openSwaps';
import { useTradePair } from '@/features/matches/tradePair';
import { GameCover } from '@/features/catalog/GameCovers';
import { SoftCover } from '@/features/catalog/SoftCover';
import { cn } from '@/components/cn';
import { colors } from '@/theme/tokens';

import { CopiesLine } from './CopiesLine';
import { useCovers } from './useCovers';
import { useWantedCopies } from './useWantedCopies';
import { useWantToggle } from './useWantToggle';
import { WantButton } from './WantButton';
import { useWantlist } from './wantlistApi';

/** Perfect matches looked at for the whole list: each reads two listings. */
const SWAPS = 20;

/**
 * The stash → Wanted (PRD W3, #20): the games the user is looking for, what can be had first, then newest. Matches (#21) and alerts
 * (#49) work from this list. Games are added here, from search results and from game pages.
 */
export function WantlistScreen({
  uid,
  limit = Infinity,
}: {
  uid: string;
  /** How many games to draw: more as the page is scrolled. Each one's cover is read when it's drawn. */
  limit?: number;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const state = useWantlist(uid);
  const want = useWantToggle();
  const [query, setQuery] = useState('');
  const [asks, setAsks] = useState<StashGroup>('all');
  const items = state.status === 'ready' ? state.items : [];
  const { near, copies } = useWantedCopies(items);
  const available = items.filter((item) => copies?.has(item.id)).length;
  const counts = {
    all: items.length,
    lit: copies && available,
    dark: copies && items.length - available,
  };
  // The last one of a group is gone: back to all of them.
  const group = counts[asks] ? asks : 'all';
  const called = items.filter((item) => isCalled(item.gameTitle, query));
  // What can be had comes first.
  const shown = [
    ...(group === 'dark' ? [] : called.filter((item) => copies?.has(item.id))),
    ...(group === 'lit' ? [] : called.filter((item) => !copies?.has(item.id))),
  ].slice(0, limit);
  const covers = useCovers(shown.map((item) => item.igdbGameId));
  // The perfect matches by what they get me: one press from the swap itself.
  const swaps = new Map(
    (useOpenSwaps(uid, useMatchFeed('perfect', SWAPS)) ?? []).map((swap) => [
      swap.igdbGameId,
      swap,
    ]),
  );
  const openSwap = (swap: Swap) => {
    useTradePair.getState().set(swap.mine.id, swap.id);
    router.navigate('/matches');
  };
  if (state.status === 'loading') return <LoadingRows />;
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
          testID="wantlist-empty"
        />
      </>
    );
  }
  return (
    <View className="gap-3" testID="wantlist">
      <StashGroups
        counts={counts}
        labels={{ lit: t('wantlist.groupFound'), dark: t('wantlist.groupMissing') }}
        open={group}
        onOpen={setAsks}
        testID="want-group"
      />
      <StashSearch query={query} onQuery={setQuery} testID="wantlist-search" />
      {shown.length === 0 ? <Text tone="secondary">{t('stash.notFound')}</Text> : null}
      {shown.map((item) => {
        const cover = covers[item.igdbGameId];
        const swap = swaps.get(item.igdbGameId);
        // Somebody has it: it lights up among those nobody does.
        const found = copies?.has(item.id) ?? false;
        return (
          <Card
            key={item.id}
            className={cn('gap-2 p-3', found && 'border-primary')}
            testID={`want-item-${item.id}`}
          >
            {found && cover ? (
              <SoftCover coverImageId={cover} tone="soft-wine" dim={0.7} size="cover_small" />
            ) : null}
            <View className="flex-row items-center gap-3">
              <View className="h-[80px] w-[52px] overflow-hidden rounded-[10px] bg-surface-raised">
                {item.platform ? <CaseStrip platform={item.platform} /> : null}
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
              {swap ? <SwapFor swap={swap} onPress={() => openSwap(swap)} /> : null}
              <View className="self-start">
                <WantButton
                  wanted
                  onCover={false}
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

/** My game that gets this one: opens the two in the trade window. */
function SwapFor({ swap, onPress }: { swap: Swap; onPress: () => void }) {
  const { t } = useTranslation();
  const { mine } = swap;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('matches.getFor', { title: mine.gameTitle })}
      onPress={onPress}
      className="items-center active:opacity-80"
      testID={`want-swap-${swap.igdbGameId}`}
    >
      <GameCover
        game={{
          key: mine.id,
          igdbGameId: mine.igdbGameId,
          gameTitle: mine.gameTitle,
          coverImageId: mine.coverImageId,
        }}
        width={48}
        framed
      />
      <View className="-mt-4">
        <Sign name="swap" size={30} />
      </View>
    </Pressable>
  );
}
