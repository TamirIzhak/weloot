import Ionicons from '@expo/vector-icons/Ionicons';
import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState, PageTabs, Text, useToast } from '@/components';
import { useRequireAuth } from '@/features/auth/authGate';
import { SHELF_SIZE, useMatchFeed } from '@/features/home/feeds';
import { useNews } from '@/features/news/news';
import { registerForPush } from '@/features/notifications/push';
import { canRetryOffer, offerErrorKey } from '@/features/offers/offerErrors';
import { startConversation } from '@/features/offers/offersApi';
import { QuickMatchScreen } from '@/features/quickMatch/QuickMatchScreen';
import { currentLanguage, formatNumber } from '@/i18n';
import { TAB_BAR_HEIGHT } from '@/navigation/TabBarVisibility';
import { colors } from '@/theme/tokens';

import { sendLater } from './laterOffer';
import { swapKey, useOpenSwaps, useSwapChoices, type Swap } from './openSwaps';
import { SwapCard } from './SwapCard';

type Page = 'swaps' | 'quick';

/**
 * The Matches tab (owner, 2026-12-31): swaps both sides want, one at a time, and next to them Quick Match, whose
 * answers make swaps possible. It opens on the swaps when there are any, else on Quick Match, and from there only the
 * user changes the page.
 */
export function MatchesScreen({ uid }: { uid: string }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const requireAuth = useRequireAuth();
  const focused = useIsFocused();
  const swaps = useOpenSwaps(uid, useMatchFeed('perfect', SHELF_SIZE));
  const { skip, offer } = useSwapChoices();
  const [page, setPage] = useState<Page | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [wasFocused, setWasFocused] = useState(focused);
  const isNew = useNews((s) => s.matches);
  const swap = swaps?.[0];
  if (swaps && page === null) setPage(swap ? 'swaps' : 'quick');
  if (focused !== wasFocused) {
    setWasFocused(focused);
    // Came for the dot on the tab.
    if (focused && isNew && swap) setPage('swaps');
  }

  const ready = useNews((s) => s.ready);
  const noticeSwaps = useNews((s) => s.noticeSwaps);
  const shown = focused && ready && page === 'swaps' ? (swaps ?? []).map(swapKey).join() : '';
  useEffect(() => {
    if (shown) noticeSwaps(uid, shown.split(','));
  }, [uid, shown, noticeSwaps]);

  const send = (key: string, { id, mine }: Swap) => {
    offer(key, true);
    startConversation({
      listingId: id,
      opener: 'offer',
      offer: { itemsFrom: [mine.id], itemsTo: [id], cashAgorot: 0 },
    }).then(
      () => {
        toast.show(t('matches.sent'), 'success');
        // A push when they answer is the point of sending an offer: ask now, if not asked yet.
        void registerForPush(true);
      },
      (error: unknown) => {
        offer(key, false);
        const reason = offerErrorKey(error, true);
        toast.show(
          t(reason),
          'error',
          canRetryOffer(reason) ? { retry: () => send(key, { id, mine } as Swap) } : undefined,
        );
      },
    );
  };
  const onOffer = (chosen: Swap) =>
    requireAuth('offer', () => {
      const key = swapKey(chosen);
      offer(key, true);
      const cancel = sendLater(() => send(key, chosen));
      toast.show(t('matches.sending'), 'success', {
        title: chosen.gameTitle,
        undo: () => {
          cancel();
          offer(key, false);
          setPage('swaps');
        },
      });
    });
  const onSkip = (chosen: Swap) => {
    const key = swapKey(chosen);
    skip(key, true);
    toast.show(t('matches.skipped'), 'success', {
      title: chosen.gameTitle,
      undo: () => {
        skip(key, false);
        setPage('swaps');
      },
    });
  };

  return (
    <View className="flex-1 bg-bg" testID="matches-screen">
      <View className="rounded-b-3xl bg-header px-4 pb-4" style={{ paddingTop: insets.top + 8 }}>
        <View className="min-h-11 flex-row items-center gap-3">
          <Text variant="heading" className="flex-1">
            {t('matches.title')}
          </Text>
          {page === 'quick' && !choosing ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('quickMatch.consoles')}
              onPress={() => setChoosing(true)}
              hitSlop={8}
              className="h-11 w-11 items-center justify-center active:opacity-80"
              testID="quick-match-consoles"
            >
              <Ionicons name="game-controller-outline" size={26} color={colors['text-primary']} />
            </Pressable>
          ) : null}
        </View>
        <PageTabs<Page>
          tabs={[
            {
              key: 'swaps',
              label: swap
                ? t('stash.count', {
                    list: t('matches.swaps'),
                    n: formatNumber(swaps.length, currentLanguage()),
                  })
                : t('matches.swaps'),
            },
            { key: 'quick', label: t('quickMatch.title') },
          ]}
          open={page ?? 'swaps'}
          onOpen={setPage}
          testID="matches-tab"
        />
      </View>
      {/* Clear of the tab bar and the chest that stands out of it. */}
      <View className="flex-1" style={{ paddingBottom: TAB_BAR_HEIGHT + 20 }}>
        {page === 'quick' ? (
          <View className="flex-1 pt-3">
            <QuickMatchScreen
              uid={uid}
              explaining={choosing}
              onExplained={() => setChoosing(false)}
            />
          </View>
        ) : swap ? (
          <ScrollView contentContainerClassName="px-4 py-4">
            <SwapCard
              key={swapKey(swap)}
              swap={swap}
              onSkip={() => onSkip(swap)}
              onOffer={() => onOffer(swap)}
            />
          </ScrollView>
        ) : swaps ? (
          <View className="p-4">
            <EmptyState
              title={t('matches.none')}
              primaryAction={{ label: t('quickMatch.title'), onPress: () => setPage('quick') }}
              testID="matches-none"
            />
          </View>
        ) : (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 48 }} />
        )}
      </View>
    </View>
  );
}
