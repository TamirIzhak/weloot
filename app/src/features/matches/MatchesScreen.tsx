import { useIsFocused, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState, ErrorState, LoadingSwap } from '@/components';
import { useNews } from '@/features/news/news';
import { TAB_BAR_HEIGHT } from '@/navigation/TabBarVisibility';

import { useTradePair } from './tradePair';
import { TradeWindow } from './TradeWindow';
import { useTrades } from './useTrades';

/** The chest stands out of the tab bar by this much. */
const CHEST = 20;

/**
 * The Matches tab (owner, 2027-01-01): a trade window. A game of mine above, what it can get below, and one button that
 * opens the ready offer. Nothing is sent before it's approved there.
 */
export function MatchesScreen({ uid }: { uid: string }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const focused = useIsFocused();
  const state = useTrades(uid);
  const pair = useTradePair();

  // Home's dot on this tab is about these.
  const ready = useNews((s) => s.ready);
  const noticeSwaps = useNews((s) => s.noticeSwaps);
  const shown = focused && ready && state.status === 'ready' ? state.firsts.join() : '';
  useEffect(() => {
    if (shown) noticeSwaps(uid, shown.split(','));
  }, [uid, shown, noticeSwaps]);

  let body;
  if (state.status === 'loading') body = <LoadingSwap />;
  else if (state.status === 'error') body = <ErrorState title={t('matches.loadFailed')} />;
  else if (state.trades.length === 0)
    body = (
      <View className="flex-1 justify-center p-4">
        <EmptyState
          title={t('matches.none')}
          primaryAction={{
            label: t('library.add'),
            onPress: () =>
              router.push({ pathname: '/add', params: { to: 'library', from: 'matches' } }),
          }}
          testID="matches-none"
        />
      </View>
    );
  else
    body = (
      <TradeWindow
        trades={state.trades}
        give={pair.give}
        get={pair.get}
        onPair={pair.set}
        onOffer={(mine, get) =>
          router.push({
            pathname: '/swap/[listingId]',
            params: { listingId: get.id, mine: mine.id },
          })
        }
      />
    );
  return (
    <View
      className="flex-1 bg-bg"
      style={{ paddingTop: insets.top, paddingBottom: TAB_BAR_HEIGHT + insets.bottom + CHEST }}
      testID="matches-screen"
    >
      {body}
    </View>
  );
}
