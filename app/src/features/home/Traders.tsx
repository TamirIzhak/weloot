import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { HomeBoards } from '@weloot/shared';

import { cn, Sign, Text } from '@/components';
import { Avatar } from '@/features/profile/Avatar';
import { PersonLink } from '@/features/profile/PersonLink';
import { usePublicProfile } from '@/features/profile/usePublicProfile';
import { currentLanguage, formatNumber, isolate } from '@/i18n';

import { Part } from './tiles';

type Trader = HomeBoards['traders'][number];

/** As on a podium: the second, the first, the third. */
const PODIUM = [1, 0, 2] as const;
const HEIGHTS = [136, 92, 76] as const;

/** Who traded with the most people: three on a podium, and up to seven more below it. */
export function Traders({ traders }: { traders: readonly Trader[] }) {
  const { t } = useTranslation();
  // Without three there's no podium: someone may be blocked by the viewer.
  if (traders.length < PODIUM.length) return null;
  return (
    <Part title={t('home.boards.traders')} testID="home-traders">
      <View className="flex-row items-end gap-1.5 px-4">
        {PODIUM.map((i) => {
          const trader = traders[i];
          return trader ? <Step key={trader.userId} trader={trader} i={i} /> : null;
        })}
      </View>
      {traders.length > PODIUM.length ? (
        <View className="mx-4 overflow-hidden rounded-card border-2 border-border bg-surface">
          {traders.slice(PODIUM.length).map((trader, i) => (
            <Row key={trader.userId} trader={trader} place={i + PODIUM.length + 1} />
          ))}
        </View>
      ) : null}
    </Part>
  );
}

function useTrader({ userId, count }: Trader, place: number) {
  const { t } = useTranslation();
  const state = usePublicProfile(userId);
  const profile = state.status === 'ready' ? state.profile : undefined;
  const n = formatNumber(count, currentLanguage());
  const name = profile ? isolate(profile.username) : '';
  return { profile, n, name, label: t('home.boards.trader', { place, name, n }) };
}

function Step({ trader, i }: { trader: Trader; i: (typeof PODIUM)[number] }) {
  const { profile, n, name, label } = useTrader(trader, i + 1);
  const first = i === 0;
  const size = first ? 96 : 66;
  return (
    <PersonLink
      uid={trader.userId}
      accessibilityLabel={label}
      className="flex-1 items-center gap-1.5"
      testID={`home-trader-${i + 1}`}
    >
      <View className={cn('rounded-full border-[3px]', first ? 'border-primary' : 'border-border')}>
        <Avatar uid={trader.userId} profile={profile} size={size} />
      </View>
      <Text variant="subheading" numberOfLines={1} adjustsFontSizeToFit className="text-center">
        {name}
      </Text>
      <View
        className={cn(
          'items-center self-stretch rounded-t-[12px] pt-1.5',
          first ? 'bg-primary' : 'bg-border',
        )}
        style={{ height: HEIGHTS[i] }}
      >
        <Text
          className={cn(
            'font-display',
            first ? 'text-[64px] leading-[66px] text-on-primary' : 'text-[38px] leading-[40px]',
          )}
        >
          {formatNumber(i + 1, currentLanguage())}
        </Text>
        <View className="flex-row items-center gap-1.5">
          <View className={cn('rounded-[8px]', first && 'bg-on-primary p-0.5')}>
            <Sign name="swap" size={24} />
          </View>
          <Text
            className={cn('font-display text-[22px] leading-[26px]', first && 'text-on-primary')}
          >
            {n}
          </Text>
        </View>
      </View>
    </PersonLink>
  );
}

function Row({ trader, place }: { trader: Trader; place: number }) {
  const { profile, n, name, label } = useTrader(trader, place);
  return (
    <PersonLink
      uid={trader.userId}
      accessibilityLabel={label}
      className={cn(
        'h-14 flex-row items-center gap-3 px-3',
        place > PODIUM.length + 1 && 'border-t border-border',
      )}
      testID={`home-trader-${place}`}
    >
      <Text tone="accent" className="w-7 text-center font-display text-[26px] leading-[30px]">
        {formatNumber(place, currentLanguage())}
      </Text>
      <Avatar uid={trader.userId} profile={profile} size={38} />
      <Text variant="subheading" numberOfLines={1} className="flex-1">
        {name}
      </Text>
      <Sign name="swap" size={24} />
      <Text className="font-display text-[22px] leading-[26px]">{n}</Text>
    </PersonLink>
  );
}
