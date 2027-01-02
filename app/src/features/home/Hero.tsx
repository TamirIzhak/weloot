import { getAuth } from '@react-native-firebase/auth';
import { useIsFocused, useRouter } from 'expo-router';
import { useEffect, useImperativeHandle, useState, type ReactNode, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useAnimatedReaction, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Button, cn, Dot, PriceTag, Sign, Text, useToast } from '@/components';
import { GameCover, type CoverGame } from '@/features/catalog/GameCovers';
import { waitingFor } from '@/features/inbox/groups';
import { useOfferOwned } from '@/features/library/libraryApi';
import type { ListingTileData } from '@/features/listings/grid/ListingTile';
import { usePublishMode } from '@/features/listings/publishMode';
import type { Swap } from '@/features/matches/openSwaps';
import type { Conversation } from '@/features/offers/offersApi';
import { openOffers, sidesFor, type Open } from '@/features/offers/stage';
import { Avatar } from '@/features/profile/Avatar';
import { PersonLink } from '@/features/profile/PersonLink';
import { usePublicProfile } from '@/features/profile/usePublicProfile';
import { addWant } from '@/features/wantlist/wantlistApi';
import { currentLanguage, formatNumber, formatPrice, isolate } from '@/i18n';

import { GamePickSheet, type PickedGame } from './GamePickSheet';
import { track, trackSeen, type StartFrom } from './homeEvents';
import { Stage } from './stage/Stage';
import { STAGE_HEIGHT } from './stage/parts';
import { NEAR_MAX } from './stage/near';
import { DROPPED } from './stage/scenes';

const COVER = 104;

/** Two things facing each other, with what can be done about them. */
function Facing({
  clear = false,
  top,
  give,
  get,
  children,
  testID,
}: {
  /** Below the sign for the profile, which a guest has in the corner. */
  clear?: boolean;
  top?: ReactNode;
  give: ReactNode;
  get: ReactNode;
  children: ReactNode;
  testID: string;
}) {
  return (
    <View
      className={cn('mx-4 gap-3.5 rounded-3xl bg-header px-4 py-4', clear ? 'mt-16' : 'mt-2')}
      testID={testID}
    >
      {top}
      <View className="flex-row items-center justify-center gap-2.5">
        {give}
        <Sign name="swap" size={40} />
        {get}
      </View>
      {children}
    </View>
  );
}

const Person = ({ uid, title }: { uid: string; title: (name: string) => string }) => {
  const { t } = useTranslation();
  const owner = usePublicProfile(uid);
  const profile = owner.status === 'ready' ? owner.profile : undefined;
  return (
    <PersonLink uid={uid} className="flex-row items-center justify-center gap-2.5">
      <Avatar uid={uid} profile={profile} size={42} />
      <Text variant="heading" numberOfLines={1} adjustsFontSizeToFit className="shrink">
        {title(isolate(profile?.username ?? t('chat.someone')))}
      </Text>
    </PersonLink>
  );
};

/** What waits for a member, or the best swap they could make. `null` with neither. */
export type Waiting =
  { kind: 'offer'; conversation: Conversation; offer: Open } | { kind: 'swap'; swap: Swap };

/** An offer to answer or a swap to confirm, the most urgent first; then a swap that could be. */
export function waitingHero(
  me: string,
  conversations: readonly Conversation[] | null,
  swaps: readonly Swap[] | null,
): Waiting | null {
  for (const conversation of waitingFor(conversations ?? [], me)) {
    const offer = openOffers(conversation, me)[0];
    if (offer && offer.stage !== 'rate') return { kind: 'offer', conversation, offer };
  }
  const swap = swaps?.[0];
  return swap ? { kind: 'swap', swap } : null;
}

/** Up top for a member: one thing, and the one button for it. */
export function MemberHero({
  me,
  waiting,
  isNew,
  onOpenSwap,
}: {
  me: string;
  waiting: Waiting;
  /** A swap that wasn't there last time. */
  isNew: boolean;
  onOpenSwap: (swap: Swap) => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  if (waiting.kind === 'swap') {
    const { swap } = waiting;
    return (
      <Facing
        top={<Person uid={swap.ownerId} title={(name) => t('home.hero.swapWith', { name })} />}
        give={<GameCover game={{ key: swap.mine.id, ...swap.mine }} width={COVER} />}
        get={
          <View>
            <GameCover game={{ key: swap.id, ...swap }} width={COVER} />
            {isNew ? (
              <Dot onCover className="absolute -start-1 -top-1" testID={`new-${swap.id}`} />
            ) : null}
          </View>
        }
        testID="home-hero-swap"
      >
        <Button
          size="lg"
          label={t('matches.offer')}
          onPress={() => onOpenSwap(swap)}
          testID="home-hero-go"
        />
      </Facing>
    );
  }
  const { conversation, offer } = waiting;
  const other = conversation.participants.find((person) => person !== me) ?? '';
  const { give, get, giveCash, getCash } = sidesFor(offer, me);
  const confirm = offer.stage === 'confirm';
  return (
    <Facing
      top={
        <Person
          uid={other}
          title={(name) => t(confirm ? 'home.hero.swapped' : 'chat.offer.fromThem', { name })}
        />
      }
      give={<Side games={give} cash={giveCash} />}
      get={<Side games={get} cash={getCash} />}
      testID="home-hero-offer"
    >
      <Button
        size="lg"
        label={t(confirm ? 'home.hero.confirm' : 'home.hero.answer')}
        onPress={() =>
          router.push({ pathname: '/conversations/[id]', params: { id: conversation.id } })
        }
        testID="home-hero-go"
      />
    </Facing>
  );
}

/** One side of an offer: its first game, how many more, and money. */
function Side({ games, cash }: { games: readonly CoverGame[]; cash: number }) {
  const [first, ...more] = games;
  const price = cash > 0 ? formatPrice(cash, currentLanguage()) : null;
  if (!first) return price ? <PriceTag price={price} width={COVER} /> : null;
  return (
    <View>
      <GameCover game={first} width={COVER} />
      {more.length > 0 ? (
        <View className="absolute -end-2 -top-2 rounded-chip bg-primary px-2 py-0.5">
          <Text className="font-display text-[17px] leading-[20px] text-on-primary">
            {isolate(`+${more.length}`)}
          </Text>
        </View>
      ) : null}
      {price ? (
        <View className="absolute -start-1 bottom-2.5">
          <PriceTag price={price} width={84} />
        </View>
      ) : null}
    </View>
  );
}

/** Asks which game they've finished. */
export type StartHandle = { start: () => void };

const asCover = (tile: ListingTileData): CoverGame => ({ key: tile.id, ...asPicked(tile) });

const asPicked = (tile: ListingTileData): PickedGame => ({
  igdbGameId: tile.igdbGameId,
  gameTitle: tile.gameTitle,
  platform: tile.platform,
  coverImageId: tile.coverImageId,
});

/**
 * For who has nothing listed yet: the stage (`stage`, for guests), and "which game have you finished?". The answer faces
 * a game they could get, and only swapping or selling it asks to sign in. `start` asks it from elsewhere on the page.
 */
export function StartHero({
  ref,
  onTop,
  stage,
  near,
  pictured,
  scrollY,
}: {
  ref?: Ref<StartHandle>;
  /** Goes back to the page's top, where the answer is. */
  onTop: (() => void) | undefined;
  stage: boolean;
  near: readonly ListingTileData[];
  pictured: readonly ListingTileData[];
  scrollY: SharedValue<number>;
}) {
  const { t } = useTranslation();
  const focused = useIsFocused();
  const toast = useToast();
  const offerOwned = useOfferOwned();
  const [picking, setPicking] = useState<'give' | 'get' | null>(null);
  const [mine, setMine] = useState<PickedGame | null>(null);
  const [wished, setWished] = useState<PickedGame | null>(null);
  const [inView, setInView] = useState(true);
  useAnimatedReaction(
    () => scrollY.get() < STAGE_HEIGHT * 0.7,
    (now, before) => {
      if (before !== null && now !== before) scheduleOnRN(setInView, now);
    },
  );
  const [from, setFrom] = useState<StartFrom>('top');
  const start = (where: StartFrom) => {
    setFrom(where);
    setPicking('give');
    if (stage) track({ name: 'guest_start_pressed', from: where });
  };
  useImperativeHandle(ref, () => ({ start: () => start('end') }));
  useEffect(() => {
    if (stage) trackSeen();
  }, [stage]);
  const others = pictured.filter((tile) => tile.igdbGameId !== mine?.igdbGameId);
  const suggested =
    others.find((tile) => tile.isForTrade && tile.platform === mine?.platform) ??
    others.find((tile) => tile.isForTrade) ??
    others[0];
  const get = wished ?? (suggested ? asPicked(suggested) : null);

  const list = (mode: 'swap' | 'price') => {
    if (!mine) return;
    usePublishMode.getState().setMode(mode);
    offerOwned(mine, () => {
      // What they chose themselves goes on Wanted: that's who a swap is looked for with.
      const uid = getAuth().currentUser?.uid;
      if (!uid || !wished || mode !== 'swap') return;
      const { igdbGameId, gameTitle, platform } = wished;
      addWant(uid, { igdbGameId, gameTitle, platform }).catch(() =>
        toast.show(t('wantlist.errors.saveFailed'), 'error'),
      );
    });
  };

  const side = (game: PickedGame | null, which: 'give' | 'get') => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t(`matches.${which}`)}: ${game?.gameTitle ?? ''}`}
      onPress={() => setPicking(which)}
      className="items-center gap-1.5 active:opacity-80"
      testID={`home-hero-${which}`}
    >
      <Text variant="subheading" className="text-notice">
        {t(`matches.${which}`)}
      </Text>
      {game ? (
        <GameCover game={{ ...game, key: which }} width={COVER} />
      ) : (
        <View className="h-[155px] w-[104px] items-center justify-center rounded-[12px] border-2 border-dashed border-notice/50">
          <Sign name="wanted" size={42} />
        </View>
      )}
    </Pressable>
  );

  return (
    <>
      {mine ? (
        <Facing
          clear={stage}
          give={side(mine, 'give')}
          get={side(get, 'get')}
          testID="home-hero-mine"
        >
          <View className="flex-row gap-2.5">
            <Button
              size="lg"
              className="flex-1"
              label={t('home.hero.swap')}
              onPress={() => list('swap')}
              testID="home-hero-swap-it"
            />
            <Button
              size="lg"
              variant="secondary"
              className="flex-1"
              label={t('home.hero.sell')}
              onPress={() => list('price')}
              testID="home-hero-sell-it"
            />
          </View>
        </Facing>
      ) : (
        <View>
          {stage ? (
            <Stage
              playing={focused && inView && picking === null}
              // The map closes in on the nearest.
              near={[...near]
                .sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity))
                .slice(0, NEAR_MAX)
                .map((tile) => ({
                  ...asCover(tile),
                  distance: t('listings.tile.distance', {
                    km: formatNumber(
                      Math.max(1, Math.round(tile.distanceKm ?? 1)),
                      currentLanguage(),
                    ),
                  }),
                }))}
              listed={pictured.slice(0, DROPPED).map(asCover)}
            />
          ) : null}
          <View className="px-4 pt-1">
            <Button
              size="lg"
              fullWidth
              label={t('home.swap.addTitle')}
              onPress={() => start('top')}
              testID="home-start"
            />
            {stage ? (
              <Text tone="secondary" className="pt-2 text-center">
                {t('home.swap.free')}
              </Text>
            ) : null}
          </View>
        </View>
      )}
      {picking ? (
        <GamePickSheet
          title={t(picking === 'give' ? 'home.swap.addTitle' : 'home.hero.getTitle')}
          games={pictured
            .filter(
              ({ igdbGameId }) => igdbGameId !== (picking === 'give' ? wished : mine)?.igdbGameId,
            )
            .map(asPicked)}
          onPick={(game) => {
            if (picking === 'give') {
              if (stage && !mine) track({ name: 'guest_game_picked', from });
              setMine(game);
              if (from === 'end') onTop?.();
              if (wished?.igdbGameId === game.igdbGameId) setWished(null);
            } else setWished(game);
            setPicking(null);
          }}
          onClose={() => setPicking(null)}
        />
      ) : null}
    </>
  );
}
