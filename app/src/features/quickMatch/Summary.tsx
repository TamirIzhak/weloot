import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { PossibleSwap, WantedNearYouInput } from '@weloot/shared';

import { Button, Card, ChestIcon, GameIcon, Text } from '@/components';
import { coverUrl } from '@/features/catalog/igdbImages';
import { useListingsByIds } from '@/features/home/homeData';
import { useListingLabels } from '@/features/listings/grid/listingLabels';
import { listingToTile } from '@/features/listings/tileData';
import type { Listing } from '@/features/listings/useListing';
import { useLibrary } from '@/features/library/libraryApi';
import { useBrowsingLocation } from '@/features/location/browsingLocation';
import { registerForPush } from '@/features/notifications/push';
import { useWantlist } from '@/features/wantlist/wantlistApi';
import { currentLanguage, isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

import { loadSwaps, track } from './quickMatchApi';
import type { Answer } from './SwipeCard';

/** Offline, saves only finish once there's a connection: go on without them. */
const SAVES_MS = 5000;

/** The end of a round: swaps the answers make possible, or honestly none and what's missing for one. */
export function Summary({
  uid,
  near,
  saves,
  answers,
  onAgain,
}: {
  uid: string;
  near: WantedNearYouInput | undefined;
  saves: readonly Promise<unknown>[];
  answers: readonly Answer[];
  onAgain: () => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const wants = useWantlist(uid);
  const library = useLibrary(uid);
  const [found, setFound] = useState<PossibleSwap[] | 'loading' | 'error'>('loading');
  // The round is over: what it ended with doesn't change.
  const [round] = useState({ saves, near, wanted: answers.includes('want') });

  useEffect(() => {
    let left = false;
    const saved = Promise.race([
      Promise.all(round.saves),
      new Promise((resolve) => setTimeout(resolve, SAVES_MS)),
    ]);
    saved
      .then(() => loadSwaps(round.near ? { near: round.near } : {}))
      .then(
        ({ swaps }) => {
          track('quick_match_finished', { swaps: swaps.length });
          if (!left) setFound(swaps);
        },
        () => {
          if (!left) setFound('error');
        },
      );
    // "We'll tell you when someone offers it" needs notifications: asked once, by the system.
    if (round.wanted) void registerForPush(true);
    return () => {
      left = true;
    };
  }, [round]);

  const swaps = Array.isArray(found) ? found : [];
  const listings = useListingsByIds(swaps.map((swap) => swap.listingId));
  if (found === 'loading' || listings.status === 'loading') {
    return (
      <View className="flex-1 items-center justify-center gap-4" testID="quick-match-looking">
        <ActivityIndicator color={colors.primary} />
        <Text tone="secondary">{t('quickMatch.end.looking')}</Text>
      </View>
    );
  }
  const open = listings.status === 'ready' ? listings.value : [];
  const pairs = swaps.flatMap((swap) => {
    const listing = open.find((l) => l.id === swap.listingId);
    return listing ? [{ listing, mine: swap.mine }] : [];
  });
  const noWants = wants.status === 'ready' && wants.items.length === 0;
  const noGames = library.status === 'ready' && library.games.length === 0;
  const failed = found === 'error' || listings.status === 'error';
  const [title, body] = failed
    ? ['quickMatch.end.failed', 'quickMatch.end.failedBody']
    : pairs.length > 0
      ? [
          pairs.length === 1 ? 'quickMatch.end.foundOne' : 'quickMatch.end.found',
          'quickMatch.end.foundBody',
        ]
      : [
          'quickMatch.end.none',
          noWants
            ? 'quickMatch.end.noWants'
            : noGames
              ? 'quickMatch.end.noGames'
              : 'quickMatch.end.noneBody',
        ];
  return (
    <ScrollView
      className="flex-1"
      contentContainerClassName="grow justify-center gap-4 px-4 pt-4"
      contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
      testID="quick-match-end"
    >
      <View className="items-center gap-3">
        <ChestIcon filled size={96} />
        <Text variant="title" tone="accent" className="text-center">
          {t(title, { swaps: pairs.length })}
        </Text>
        <Text tone="secondary" className="text-center">
          {t(body)}
        </Text>
      </View>
      {pairs.map(({ listing, mine }) => (
        <SwapRow key={listing.id} listing={listing} mine={mine.gameTitle} />
      ))}
      <Button
        size="lg"
        variant={pairs.length > 0 ? 'secondary' : 'primary'}
        label={t('quickMatch.end.again')}
        onPress={onAgain}
        testID="quick-match-again"
      />
    </ScrollView>
  );
}

/** Their game for mine: opens their listing, where an offer is made. */
function SwapRow({ listing, mine }: { listing: Listing; mine: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const from = useBrowsingLocation((s) => s.location);
  const tile = listingToTile(listing, from, currentLanguage());
  const { distance } = useListingLabels(tile);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/listings/[id]', params: { id: listing.id } })}
      className="active:opacity-80"
      testID={`quick-match-swap-${listing.id}`}
    >
      <Card className="flex-row items-center gap-3.5 p-3">
        <View className="h-[104px] w-[74px] overflow-hidden rounded-[10px] bg-surface-raised">
          {listing.coverImageId ? (
            <Image
              source={coverUrl(listing.coverImageId, 'cover_big')}
              style={{ width: '100%', height: '100%' }}
              contentFit="cover"
            />
          ) : null}
        </View>
        <View className="flex-1 gap-1.5">
          <Text variant="subheading">{isolate(listing.gameTitle)}</Text>
          <View className="flex-row items-center gap-1.5">
            <GameIcon name="trade" size={18} />
            <Text className="flex-1">{t('quickMatch.end.forYours', { title: isolate(mine) })}</Text>
          </View>
          <Text variant="caption" tone="secondary">
            {[tile.areaName && isolate(tile.areaName), distance].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </Card>
    </Pressable>
  );
}
