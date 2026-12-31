import Ionicons from '@expo/vector-icons/Ionicons';
import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Text, useToast } from '@/components';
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

/**
 * The Matches tab (owner, 2026-12-31): swaps both sides want, one at a time. Without any, Quick Match's games right
 * away: every answer makes a swap more likely, so the tab is never empty.
 */
export function MatchesScreen({ uid }: { uid: string }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const requireAuth = useRequireAuth();
  const focused = useIsFocused();
  const swaps = useOpenSwaps(uid, useMatchFeed('perfect', SHELF_SIZE));
  const { skip, offer } = useSwapChoices();
  const [playing, setPlaying] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [wasFocused, setWasFocused] = useState(focused);
  const swap = swaps?.[0];
  // Out of swaps: on to the games. One that turns up meanwhile waits in the corner, and is shown on the next visit.
  if (swaps && !swap && !playing) setPlaying(true);
  if (focused !== wasFocused) {
    setWasFocused(focused);
    if (focused && swap) setPlaying(false);
  }

  const ready = useNews((s) => s.ready);
  const noticeSwaps = useNews((s) => s.noticeSwaps);
  const shown = focused && ready ? (swaps ?? []).map(swapKey).join() : '';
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
          setPlaying(false);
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
        // Back to it, also when it was the last one and the games came up.
        setPlaying(false);
      },
    });
  };

  return (
    <View className="flex-1 bg-bg" testID="matches-screen">
      <View
        className="min-h-[60px] flex-row items-center gap-3 rounded-b-3xl bg-header px-4 pb-3"
        style={{ paddingTop: insets.top + 8 }}
      >
        <Text variant="title" className="flex-1">
          {t(playing ? 'quickMatch.title' : 'matches.title')}
        </Text>
        {playing && swaps && swap ? (
          <Button
            label={t(swaps.length === 1 ? 'matches.waitingOne' : 'matches.waiting', {
              n: formatNumber(swaps.length, currentLanguage()),
            })}
            onPress={() => setPlaying(false)}
            testID="matches-waiting"
          />
        ) : null}
        {playing && !choosing ? (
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
      {/* Clear of the tab bar and the chest that stands out of it. */}
      <View className="flex-1" style={{ paddingBottom: TAB_BAR_HEIGHT + 20 }}>
        {playing ? (
          <View className="flex-1 pt-3">
            <QuickMatchScreen
              uid={uid}
              explaining={choosing}
              onExplained={() => setChoosing(false)}
            />
          </View>
        ) : swap ? (
          <ScrollView contentContainerClassName="gap-3 px-4 py-4">
            <SwapCard
              key={swapKey(swap)}
              swap={swap}
              onSkip={() => onSkip(swap)}
              onOffer={() => onOffer(swap)}
            />
            <Button
              variant="ghost"
              label={t('quickMatch.title')}
              onPress={() => setPlaying(true)}
              testID="matches-quick"
            />
          </ScrollView>
        ) : (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 48 }} />
        )}
      </View>
    </View>
  );
}
