import { useIsFocused, useRouter } from 'expo-router';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { useWindowDimensions, View } from 'react-native';
import { useAnimatedReaction, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Button, ErrorState, Skeleton, Text } from '@/components';
import {
  markOpened,
  markSeen,
  useNewForYou,
  type NewForYouItem,
} from '@/features/alerts/alertsApi';
import type { ListingTileData } from '@/features/listings/grid/ListingTile';
import { useMyListings } from '@/features/listings/myListings';
import { listingToTile } from '@/features/listings/tileData';
import { useBrowsingLocation } from '@/features/location/browsingLocation';
import { swapKey, useOpenSwaps, type Swap } from '@/features/matches/openSwaps';
import { useNews } from '@/features/news/news';
import { useMyConversations } from '@/features/offers/offersApi';
import { useDeal } from '@/features/refresh/useDeal';
import { useViewer } from '@/features/search/useViewer';
import { useWantlist } from '@/features/wantlist/wantlistApi';
import { currentLanguage } from '@/i18n';

import { Bars, Fan } from './Boards';
import { useHomeBoards } from './useHomeBoards';
import { FRESH_SHOWN, SHELF_SIZE, useHomeListings, useMatchFeed, type MatchTile } from './feeds';
import { MemberHero, StartHero, waitingHero, type StartHandle } from './Hero';
import { useListingsByIds } from './homeData';
import { useHeld, useStill } from './still';
import { Mosaic, Part, Wall } from './tiles';
import { Traders } from './Traders';

/** Pulling Home down (#208): asks for new listings, then shows other ones. */
export type HomeHandle = { load: () => Promise<unknown>; deal: () => void };

/**
 * Home (owner, 2027-01-01, from a mock-up): what happens in all of WeLoot, where Search is for who knows what they look
 * for. Up top, what waits for a member, or the stage for a guest. Below, each part makes curious for a reason of its own
 * and has a shape of its own: what was just listed, a wall of bargains, what's swapped most, what just came out, and
 * everything else. Real data only (PRD §1.2); a part without any isn't there.
 */
export function HomeScreen({
  ref,
  scrollY,
  onTop,
}: {
  ref?: Ref<HomeHandle>;
  /** Goes back to the page's top. */
  onTop?: () => void;
  /** Where the page is. */
  scrollY: SharedValue<number>;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const { uid, excludedUserIds } = useViewer();
  // Each pull reads the matched listings again, as it searches again for the others.
  const [pulls, setPulls] = useState(0);
  const livePerfect = useMatchFeed('perfect', SHELF_SIZE, pulls);
  const perfect = useHeld(livePerfect, signOf(livePerfect), uid);
  const focused = useIsFocused();
  const alerts = useAlertTiles(uid, focused, pulls);
  const conversations = useMyConversations(uid);
  useSwapNews(uid, livePerfect);
  const swaps = useOpenSwaps(uid, perfect);
  const mine = useListed(uid);
  const hero = useRef<StartHandle>(null);
  const waiting = uid ? waitingHero(uid, conversations, swaps) : null;
  const { deal, next } = useDeal();
  const boards = useHomeBoards(pulls);

  const inHero = waiting?.kind === 'swap' ? [waiting.swap] : [];
  const found = oncePerGame(alerts.tiles ?? [])
    .filter((tile) => !inHero.some(({ id }) => id === tile.id))
    .slice(0, FRESH_SHOWN);
  const isNew = useHomeNews(uid, focused, {
    tiles: alerts.tiles && perfect ? [...inHero, ...found] : null,
    found: alerts.unseen,
    perfect,
  });
  const {
    around: listed,
    retry,
    reload,
    known,
    copiesOf,
  } = useHomeListings(found, new Set(inHero.map((tile) => tile.id)), deal);
  // What was found for them leads: it doesn't come in later and push the rest.
  const around = alerts.tiles ? listed : null;
  /** New ones opened since the page did: their dot goes. */
  const [opened, setOpened] = useState<readonly string[]>([]);
  useImperativeHandle(ref, () => ({
    load: () => {
      setPulls((n) => n + 1);
      return reload();
    },
    deal: () => {
      useStill.getState().release();
      next(copiesOf([...(around?.fresh ?? []), ...(around?.bargains ?? [])]), known);
    },
  }));

  const openGame = (igdbGameId: number, title: string, platform?: string) =>
    router.push({
      pathname: '/copies/[id]',
      params: { id: String(igdbGameId), title, ...(platform ? { platform } : {}) },
    });
  const open = (item: ListingTileData) => {
    alerts.opened(item.id);
    useNews.getState().openFresh(item.id);
    setOpened((ids) => [...ids, item.id]);
    if ((item.copies ?? 1) > 1) openGame(item.igdbGameId, item.gameTitle, item.platform);
    else router.push({ pathname: '/listings/[id]', params: { id: item.id } });
  };
  const openSwap = (swap: Swap) => {
    alerts.opened(swap.id);
    useNews.getState().openFresh(swap.id);
    router.push({
      pathname: '/swap/[listingId]',
      params: { listingId: swap.id, mine: swap.mine.id },
    });
  };
  const fresh = (around?.fresh ?? []).map((tile) => ({
    ...tile,
    isNew:
      isNew(tile.id) ||
      (uid !== undefined && !opened.includes(tile.id) && !!around?.newIds.includes(tile.id)),
  }));
  const counted = boards?.swapped.length ? 'swapped' : 'wanted';
  const board = boards?.[counted] ?? [];

  return (
    <View testID="home-feed">
      {waiting && uid ? (
        <MemberHero
          me={uid}
          waiting={waiting}
          isNew={waiting.kind === 'swap' && isNew(waiting.swap.id)}
          onOpenSwap={openSwap}
        />
      ) : uid === undefined || mine === false ? (
        <StartHero
          ref={hero}
          onTop={onTop}
          stage={uid === undefined}
          near={around?.near ?? []}
          pictured={around?.pictured ?? []}
          scrollY={scrollY}
        />
      ) : null}
      {retry ? (
        <ErrorState
          title={t('search.error')}
          retryLabel={t('common.retry')}
          onRetry={retry}
          testID="home-error"
        />
      ) : around === null ? (
        <Loading />
      ) : fresh.length === 0 && around.more.length === 0 ? (
        <Text tone="secondary" className="px-4 pt-6 text-center" testID="home-nothing">
          {t('home.empty')}
        </Text>
      ) : (
        <Part
          title={t(uid && around.allNew ? 'home.sinceYesterday' : 'home.fresh')}
          testID="home-fresh"
        >
          {fresh.length === FRESH_SHOWN ? (
            <Mosaic items={fresh} onPress={open} />
          ) : (
            <Wall items={fresh} onPress={open} />
          )}
        </Part>
      )}
      {around && around.bargains.length > 0 ? (
        <Part
          title={t('home.bargains')}
          band="cream"
          onSeeAll={() => router.push({ pathname: '/feed/[kind]', params: { kind: 'bargains' } })}
          testID="home-bargains"
        >
          <Wall items={around.bargains} tag onPress={open} />
        </Part>
      ) : null}
      {board.length > 0 ? (
        <Bars
          kind={counted}
          games={board}
          scrollY={scrollY}
          onPress={(game) => openGame(game.igdbGameId, game.title)}
        />
      ) : null}
      {boards && boards.released.length > 0 ? (
        <Fan games={boards.released} onPress={(game) => openGame(game.igdbGameId, game.title)} />
      ) : null}
      <Traders
        traders={(boards?.traders ?? []).filter(
          ({ userId }) => userId === uid || !excludedUserIds.includes(userId),
        )}
      />
      {around && around.more.length > 0 ? (
        <More items={around.more} scrollY={scrollY} onPress={open} />
      ) : null}
      {uid === undefined && fresh.length > 0 ? (
        // Who got this far liked what's here. Their game and what it could bring show up top.
        <View className="px-4 pt-7">
          <Button
            size="lg"
            fullWidth
            label={t('home.swap.addTitle')}
            onPress={() => hero.current?.start()}
            testID="home-start-end"
          />
          <Text tone="secondary" className="pt-2 text-center">
            {t('home.swap.free')}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** The shape of what's coming. */
const Loading = () => (
  <View className="flex-row gap-2 px-4 pt-6" testID="home-loading">
    <Skeleton className="h-[280px] flex-[2] rounded-[12px]" />
    <Skeleton className="h-[280px] flex-1 rounded-[12px]" />
    <Skeleton className="h-[280px] flex-1 rounded-[12px]" />
  </View>
);

/** Whether the user has a game listed. Kept while the page is open, so it doesn't change under them. */
function useListed(uid: string | undefined): boolean | null {
  const mine = useMyListings(uid);
  const live =
    uid && mine.status === 'ready' ? mine.listings.some((l) => l.status === 'active') : null;
  return useHeld(live, String(live), uid);
}

/** Each picture of five, then a wall of six. */
const BLOCKS = [5, 6] as const;
const blocksOf = (items: readonly ListingTileData[]) => {
  const blocks: ListingTileData[][] = [];
  let at = 0;
  while (items.length - at >= (BLOCKS[blocks.length % 2] ?? 6)) {
    const size = BLOCKS[blocks.length % 2] ?? 6;
    blocks.push(items.slice(at, at + size));
    at += size;
  }
  // Whole rows only, when there's enough above: the rest is behind "All listings".
  const rest = items.length - at;
  const left = items.slice(at, blocks.length > 0 ? at + Math.floor(rest / 3) * 3 : undefined);
  if (left.length > 0) blocks.push(left);
  return blocks;
};

/** Everything else, more of it as the page is scrolled; what's already loaded, so scrolling costs nothing. */
function More({
  items,
  scrollY,
  onPress,
}: {
  items: readonly ListingTileData[];
  scrollY: SharedValue<number>;
  onPress: (item: ListingTileData) => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const { height } = useWindowDimensions();
  const [shown, setShown] = useState(1);
  const bottom = useSharedValue(0);
  const blocks = blocksOf(items);
  const grow = () => setShown((n) => n + 2);
  // Once for each length of the page.
  useAnimatedReaction(
    () => (bottom.get() > 0 && scrollY.get() + height * 2 > bottom.get() ? bottom.get() : 0),
    (now, before) => {
      if (now > 0 && now !== before) scheduleOnRN(grow);
    },
  );
  return (
    <Part
      title={t('home.more')}
      onLayout={({ nativeEvent: { layout } }) => bottom.set(layout.y + layout.height)}
      testID="home-more"
    >
      <View style={{ gap: 9 }}>
        {blocks
          .slice(0, shown)
          .map((block, i) =>
            i % 2 === 0 && block.length === 5 ? (
              <Mosaic key={i} items={block} turned={i % 4 === 2} onPress={onPress} />
            ) : (
              <Wall key={i} items={block} onPress={onPress} />
            ),
          )}
      </View>
      {shown >= blocks.length ? (
        <View className="items-center pt-1">
          <Button
            variant="secondary"
            label={t('home.allGames')}
            onPress={() => router.push({ pathname: '/feed/[kind]', params: { kind: 'games' } })}
            testID="home-all-games"
          />
        </View>
      ) : null}
    </Part>
  );
}

const oncePerGame = (tiles: readonly ListingTileData[]) =>
  [
    ...new Map(
      [...tiles].reverse().map((tile) => [`${tile.igdbGameId}_${tile.platform}`, tile]),
    ).values(),
  ].reverse();

/** A dot on Matches while there's a swap it hasn't shown yet. */
function useSwapNews(uid: string | undefined, perfect: readonly MatchTile[] | null) {
  const swaps = useOpenSwaps(uid, perfect);
  const seen = useNews((s) => (uid ? s.noticed[uid]?.swaps : undefined));
  const setMatches = useNews((s) => s.setMatches);
  const isNew = (swaps ?? []).some((swap) => !seen?.includes(swapKey(swap)));
  useEffect(() => setMatches(isNew), [isNew, setMatches]);
}

/** Which games, and what's given for them. */
const signOf = (tiles: readonly MatchTile[] | null) =>
  (tiles ?? []).map((tile) => `${tile.id}:${tile.mine?.id ?? ''}`).join();

/**
 * Which games on Home are new: found by the user's stash or alerts, or from a new perfect match. While another tab is
 * open they put a dot on Home's; once Home shows them they keep their own until opened, or until the app restarts.
 * Only games Home really shows count, so a dot never leads to nothing.
 */
function useHomeNews(
  uid: string | undefined,
  focused: boolean,
  {
    tiles,
    found,
    perfect,
  }: {
    tiles: ListingTileData[] | null;
    found: readonly string[];
    perfect: MatchTile[] | null;
  },
) {
  const { ready, fresh, setHome, addFresh, noticeMatches } = useNews();
  const known = useNews((s) => (uid ? s.noticed[uid]?.matches : undefined));
  const matched = (perfect ?? []).filter((tile) => known && !known.includes(tile.ownerId));
  const news = new Set([...found, ...matched.map((tile) => tile.id)]);
  const shown = (tiles ?? []).filter((tile) => news.has(tile.id)).map((tile) => tile.id);
  const shownKey = shown.join(',');
  // The first time on this phone, the matches that are there aren't news.
  const people = perfect && ready ? perfect.map((tile) => tile.ownerId).join(',') : null;
  const first = known === undefined;
  useEffect(() => {
    if (!uid || !ready || people === null) {
      setHome(false);
      return;
    }
    if (!focused && !first) {
      setHome(shownKey !== '');
      return;
    }
    setHome(false);
    if (shownKey) addFresh(shownKey.split(','));
    noticeMatches(uid, people ? people.split(',') : []);
  }, [uid, ready, focused, first, people, shownKey, setHome, addFresh, noticeMatches]);
  return (id: string) => fresh.includes(id);
}

const NONE: NewForYouItem[] = [];

/**
 * Listings the user's alerts and stash found (PRD W8), newest first; showing them marks them as seen. Those found for a
 * wish that's off Wanted by now aren't for them any more.
 */
function useAlertTiles(uid: string | undefined, focused: boolean, version: number) {
  const language = currentLanguage();
  const browsing = useBrowsingLocation((s) => s.location);
  const found = useNewForYou(uid);
  const wants = useWantlist(uid);
  const wished = wants.status === 'ready' ? wants.items.map((want) => want.id) : null;
  const live =
    uid && found.status === 'ready' && wants.status !== 'loading'
      ? found.items.filter(
          ({ alertKey }) =>
            !wished || !alertKey.startsWith('w_') || wished.includes(alertKey.slice(2)),
        )
      : null;
  const items =
    useHeld(live, (live ?? NONE).map((i) => `${i.listingId}:${i.seenAt ? 1 : 0}`).join(), uid) ??
    NONE;
  const listings = useListingsByIds(
    items.map((item) => item.listingId),
    version,
  );

  useEffect(() => {
    if (uid && focused && items.length > 0) markSeen(uid, items);
  }, [uid, focused, items]);

  const loading = uid && (found.status === 'loading' || listings.status === 'loading');
  return {
    tiles: loading
      ? null
      : listings.status === 'ready'
        ? listings.value.map((l) => listingToTile(l, browsing, language))
        : [],
    unseen: items.filter((item) => !item.seenAt).map((item) => item.listingId),
    opened: (listingId: string) => {
      const item = items.find((i) => i.listingId === listingId);
      if (uid && item) markOpened(uid, item);
    },
  };
}
