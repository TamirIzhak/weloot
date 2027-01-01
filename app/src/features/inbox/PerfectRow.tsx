import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Sign, Text } from '@/components';
import { GameCover } from '@/features/catalog/GameCovers';
import { useMatchFeed } from '@/features/home/feeds';
import { useOpenSwaps } from '@/features/matches/openSwaps';
import { coverOf } from '@/features/matches/TradeWindow';
import { useTradePair } from '@/features/matches/tradePair';
import { currentLanguage, formatNumber, isolate } from '@/i18n';

/** Looked at for the row: with this many, it says "20+". */
const MOST = 20;
const COVERS = 3;
const COVER = 44;

/**
 * The perfect matches that wait for an offer, in one row of one height however many there are: the chats below stay
 * where they are (owner, 2027-01-01). One opens its ready offer; more open the trade window.
 */
export function PerfectRow({ me }: { me: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const swaps = useOpenSwaps(me, useMatchFeed('perfect', MOST)) ?? [];
  const [first] = swaps;
  if (!first) return null;
  const only = swaps.length === 1;
  const count = `${formatNumber(swaps.length, currentLanguage())}${swaps.length >= MOST ? '+' : ''}`;
  const open = () => {
    if (only) {
      router.push({
        pathname: '/swap/[listingId]',
        params: { listingId: first.id, mine: first.mine.id },
      });
      return;
    }
    useTradePair.getState().set(first.mine.id, first.id);
    router.navigate('/matches');
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        only
          ? `${t('matches.perfect')}: ${first.mine.gameTitle}, ${first.gameTitle}`
          : `${t('matches.perfectMany')}: ${count}`
      }
      onPress={open}
      className="mx-4 mb-1 mt-3 h-[88px] flex-row items-center gap-3 rounded-card border-[3px] border-primary bg-surface px-3 active:opacity-80"
      testID="inbox-perfect"
    >
      {only ? (
        <View className="flex-row items-center gap-1.5">
          <GameCover game={coverOf(first.mine)} width={COVER} />
          <Sign name="swap" size={28} />
          <GameCover game={coverOf(first)} width={COVER} />
        </View>
      ) : (
        <View className="flex-row items-center gap-1.5">
          {swaps.slice(0, COVERS).map((swap) => (
            <GameCover key={`${swap.id}:${swap.mine.id}`} game={coverOf(swap)} width={COVER} />
          ))}
        </View>
      )}
      <Text variant="subheading" className="flex-1" numberOfLines={2}>
        {t(only ? 'matches.perfect' : 'matches.perfectMany')}
      </Text>
      {only ? null : (
        <View className="min-w-7 items-center rounded-chip bg-primary px-1.5 py-0.5">
          <Text variant="caption" className="font-semibold text-on-primary">
            {isolate(count)}
          </Text>
        </View>
      )}
    </Pressable>
  );
}
