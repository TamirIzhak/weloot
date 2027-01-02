import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, View } from 'react-native';
import Animated, {
  Easing,
  useReducedMotion,
  useSharedValue,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Button, cn, Sign, Text } from '@/components';
import { type CoverGame, STRIP } from '@/features/catalog/GameCovers';
import { useListingLabels } from '@/features/listings/grid/listingLabels';
import type { Listing } from '@/features/listings/useListing';
import { Avatar } from '@/features/profile/Avatar';
import { PersonLink } from '@/features/profile/PersonLink';
import { usePublicProfile } from '@/features/profile/usePublicProfile';
import { isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

import { FacingCovers } from '@/features/catalog/SoftCover';
import { AllGames } from './AllGames';
import type { Get, Trade } from './trades';
import { tallest, Wheel } from './Wheel';

const LABEL = 44;
const WHO = 62;
const BUTTON = 72;
const SIGN = 48;
const CROSS = { duration: 620, easing: Easing.inOut(Easing.cubic) };
/** By then the ready offer covers the screen. */
const BACK_MS = 500;
type Side = 'give' | 'get';

/**
 * The wheels get what's left above the names and the button. A cover gets what fits beside the other one, and
 * leaves room for the next ones above and below.
 */
export function wheelSize(width: number, height: number): { wheel: number; cover: number } {
  const wheel = Math.max(160, height - LABEL - WHO - BUTTON);
  const beside = width / 2 - SIGN + 4;
  const inside = ((tallest(wheel) - STRIP) * 3) / 4;
  return { wheel, cover: Math.round(Math.max(60, Math.min(180, beside, inside))) };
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
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [turning, setTurning] = useState(false);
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

  const { wheel, cover } = wheelSize(size.width, size.height);
  /** The other wheel is half the screen away: to the left in Hebrew. */
  const across = (size.width / 2) * (I18nManager.isRTL ? -1 : 1);
  const commit = () => {
    setCrossing(null);
    onOffer(mine, chosen);
    // Back from the ready offer, both are where they were.
    setTimeout(() => flown.set(0), BACK_MS);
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
      onLayout={({ nativeEvent: { layout } }) =>
        setSize({ width: Math.floor(layout.width), height: Math.floor(layout.height) })
      }
      pointerEvents={crossing === key ? 'none' : 'auto'}
      testID="trade-window"
    >
      {size.height === 0 ? null : (
        <>
          {/* Side by side, so a thumb turns either one. */}
          <View className="flex-row overflow-hidden" style={{ height: wheel }}>
            <FacingCovers
              left={I18nManager.isRTL ? chosen.coverImageId : mine.coverImageId}
              right={I18nManager.isRTL ? mine.coverImageId : chosen.coverImageId}
              width={size.width}
              height={wheel}
            />
            <Wheel
              games={trades.map((other) => coverOf(other.mine))}
              index={giveAt}
              onIndex={(to) => {
                const next = trades[to];
                if (next) onPair(next.mine.id, null);
              }}
              onOpen={() => router.push({ pathname: '/listings/[id]', params: { id: mine.id } })}
              onTurning={setTurning}
              width={cover}
              height={wheel}
              flight={{ at: flown, by: across }}
              label={t('matches.give')}
              testID="give"
            />
            {/* What another game of mine gets is another wheel: it turns in. */}
            <Wheel
              key={mine.id}
              spinIn
              games={gets.map(coverOf)}
              index={getAt}
              onIndex={(to) => onPair(mine.id, gets[to]?.id ?? null)}
              onOpen={() => router.push({ pathname: '/listings/[id]', params: { id: chosen.id } })}
              onTurning={setTurning}
              width={cover}
              height={wheel}
              flight={{ at: flown, by: -across }}
              label={t('matches.get')}
              testID="get"
            />
            <View
              className="absolute inset-0 items-center justify-center"
              pointerEvents="none"
              testID={chosen.perfect ? 'trade-perfect' : 'trade-other'}
            >
              <Animated.View key={key} {...(chosen.perfect ? { entering: ZoomIn } : {})}>
                <View
                  className={cn(
                    'rounded-chip border-2 bg-bg p-1',
                    chosen.perfect ? 'border-primary' : 'border-border',
                  )}
                >
                  <Sign name="swap" size={SIGN - 14} />
                </View>
              </Animated.View>
            </View>
          </View>
          <View className="flex-row">
            <Label title={t('matches.give')} onPress={() => setAll('give')} testID="give-all" />
            <Label title={t('matches.get')} onPress={() => setAll('get')} testID="get-all" />
          </View>
          <Who get={chosen} />
          <View className="px-4 pt-2">
            <Button
              size="lg"
              fullWidth
              label={t('matches.offer')}
              disabled={turning}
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

/** Which side this is, and the way to all of its games. */
function Label({ title, onPress, testID }: { title: string; onPress: () => void; testID: string }) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('matches.all', { side: title })}
      onPress={onPress}
      hitSlop={6}
      className="flex-row items-center flex-1 justify-center gap-2 px-4 active:opacity-70"
      style={{ height: LABEL }}
      testID={testID}
    >
      <Text className="font-display text-[18px]" tone="secondary">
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
      <PersonLink uid={get.ownerId} className="flex-row items-center gap-2">
        <Avatar uid={get.ownerId} profile={profile} size={26} />
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {[isolate(profile?.username ?? t('chat.someone')), distance].filter(Boolean).join(' · ')}
        </Text>
      </PersonLink>
    </View>
  );
}
