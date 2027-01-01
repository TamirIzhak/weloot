import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  useReducedMotion,
  useSharedValue,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Button, cn, Sign, Text } from '@/components';
import { coverHeight, type CoverGame } from '@/features/catalog/GameCovers';
import { useListingLabels } from '@/features/listings/grid/listingLabels';
import type { Listing } from '@/features/listings/useListing';
import { Avatar } from '@/features/profile/Avatar';
import { usePublicProfile } from '@/features/profile/usePublicProfile';
import { isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

import { AllGames } from './AllGames';
import { Carousel } from './Carousel';
import type { Get, Trade } from './trades';

const LABEL = 40;
const SIGN = 60;
const WHO = 62;
const BUTTON = 72;
const CROSS = { duration: 620, easing: Easing.inOut(Easing.cubic) };
type Side = 'give' | 'get';

/** As wide as the height lets them be: what's given is smaller than what's got. */
export function coverWidths(height: number): Record<Side, number> {
  const room = height - LABEL * 2 - SIGN - WHO - BUTTON;
  const width = (share: number, most: number) =>
    Math.round(Math.max(56, Math.min(most, ((room * share - 22) * 3) / 4)));
  return { give: width(0.44, 132), get: width(0.56, 172) };
}

export const coverOf = (game: {
  id: string;
  igdbGameId: number;
  gameTitle: string;
  platform: Listing['platform'];
  coverImageId?: string | undefined;
}): CoverGame => ({
  key: game.id,
  igdbGameId: game.igdbGameId,
  gameTitle: game.gameTitle,
  platform: game.platform,
  coverImageId: game.coverImageId,
});

export function TradeWindow({
  trades,
  give,
  get,
  onPair,
  onOffer,
}: {
  trades: readonly Trade[];
  /** The listings chosen; the first ones when they aren't here (any more). */
  give: string | null;
  get: string | null;
  onPair: (give: string, get: string | null) => void;
  onOffer: (mine: Listing, get: Get) => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const calm = useReducedMotion();
  const [height, setHeight] = useState(0);
  const [all, setAll] = useState<Side | null>(null);
  const [crossing, setCrossing] = useState<string | null>(null);
  const flown = useSharedValue(0);

  const giveAt = Math.max(
    0,
    trades.findIndex((trade) => trade.mine.id === give),
  );
  const trade = trades[giveAt];
  const getAt = Math.max(0, trade?.gets.findIndex((other) => other.id === get) ?? 0);
  const chosen = trade?.gets[getAt];
  const key = `${trade?.mine.id}:${chosen?.id}`;
  // The next swap is in place: its covers start where they belong.
  useEffect(() => flown.set(0), [key, flown]);
  if (!trade || !chosen) return null;
  const { mine, gets } = trade;

  const widths = coverWidths(height);
  const apart = (coverHeight(widths.give) + coverHeight(widths.get)) / 2 + SIGN + LABEL;
  const commit = () => {
    setCrossing(null);
    onOffer(mine, chosen);
  };
  const offer = () => {
    if (calm) return commit();
    setCrossing(key);
    flown.set(
      withTiming(1, CROSS, () => {
        scheduleOnRN(commit);
      }),
    );
  };

  return (
    <View
      className="flex-1"
      onLayout={({ nativeEvent }) => setHeight(Math.floor(nativeEvent.layout.height))}
      pointerEvents={crossing === key ? 'none' : 'auto'}
      testID="trade-window"
    >
      {height === 0 ? null : (
        <>
          <Label title={t('matches.give')} onPress={() => setAll('give')} testID="give-all" />
          <View style={{ zIndex: 1 }}>
            <Carousel
              games={trades.map((other) => coverOf(other.mine))}
              index={giveAt}
              onIndex={(to) => {
                const next = trades[to];
                if (next) onPair(next.mine.id, null);
              }}
              onOpen={() => router.push({ pathname: '/listings/[id]', params: { id: mine.id } })}
              width={widths.give}
              height={coverHeight(widths.give)}
              flight={{ at: flown, by: apart }}
              label={t('matches.give')}
              testID="give"
            />
          </View>
          <View
            className="flex-row items-center gap-3.5 px-4"
            style={{ height: SIGN }}
            testID={chosen.perfect ? 'trade-perfect' : 'trade-other'}
          >
            <Line gold={chosen.perfect} />
            <Animated.View key={key} {...(chosen.perfect ? { entering: ZoomIn } : {})}>
              <Sign name="swap" size={52} />
            </Animated.View>
            <Line gold={chosen.perfect} />
          </View>
          <Label title={t('matches.get')} onPress={() => setAll('get')} testID="get-all" />
          {/* What another game of mine gets is another row: it drops in from above. */}
          <Animated.View key={mine.id} entering={FadeInDown.duration(260)} style={{ zIndex: 2 }}>
            <Carousel
              games={gets.map(coverOf)}
              index={getAt}
              onIndex={(to) => onPair(mine.id, gets[to]?.id ?? null)}
              onOpen={() => router.push({ pathname: '/listings/[id]', params: { id: chosen.id } })}
              width={widths.get}
              height={coverHeight(widths.get)}
              flight={{ at: flown, by: -apart }}
              label={t('matches.get')}
              testID="get"
            />
          </Animated.View>
          <Who get={chosen} />
          <View className="px-4 pt-2">
            <Button
              size="lg"
              fullWidth
              label={t('matches.offer')}
              onPress={offer}
              testID="swap-offer"
            />
          </View>
        </>
      )}
      <AllGames
        open={all !== null}
        title={t(all === 'get' ? 'matches.get' : 'matches.give')}
        games={
          all === 'get'
            ? gets.map((other) => ({ ...coverOf(other), perfect: other.perfect }))
            : trades.map((other) => ({
                ...coverOf(other.mine),
                perfect: other.gets[0]?.perfect ?? false,
              }))
        }
        chosen={all === 'get' ? chosen.id : mine.id}
        onChoose={(id) => {
          if (all === 'get') onPair(mine.id, id);
          else onPair(id, null);
          setAll(null);
        }}
        onClose={() => setAll(null)}
      />
    </View>
  );
}

const Line = ({ gold }: { gold: boolean }) => (
  <View className={cn('h-[3px] flex-1 rounded-chip', gold ? 'bg-primary' : 'bg-border')} />
);

/** Which side this is, and the way to all of its games. */
function Label({ title, onPress, testID }: { title: string; onPress: () => void; testID: string }) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('matches.all', { side: title })}
      onPress={onPress}
      hitSlop={6}
      className="flex-row items-center justify-center gap-2 self-center px-4 active:opacity-70"
      style={{ height: LABEL }}
      testID={testID}
    >
      <Text className="font-display text-[21px]" tone="secondary">
        {title}
      </Text>
      <Ionicons name="grid" size={16} color={colors.primary} />
    </Pressable>
  );
}

/** What it is, whose, and how far. */
function Who({ get }: { get: Get }) {
  const { t } = useTranslation();
  const { distance } = useListingLabels(get);
  const owner = usePublicProfile(get.ownerId);
  const profile = owner.status === 'ready' ? owner.profile : undefined;
  return (
    <View className="flex-1 items-center justify-center gap-1 px-4" style={{ minHeight: WHO }}>
      <Text className="font-medium" numberOfLines={1}>
        {isolate(get.gameTitle)}
      </Text>
      <View className="flex-row items-center gap-2">
        <Avatar uid={get.ownerId} profile={profile} size={26} />
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {[isolate(profile?.username ?? t('chat.someone')), distance].filter(Boolean).join(' · ')}
        </Text>
      </View>
    </View>
  );
}
