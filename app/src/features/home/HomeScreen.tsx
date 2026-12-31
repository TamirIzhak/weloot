import { Image } from 'expo-image';
import { useIsFocused, useRouter } from 'expo-router';
import { useContext, useEffect, useImperativeHandle, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';

import { dealt, PLATFORM_KEYS, PLATFORMS } from '@weloot/shared';

import { Button, Card, Chip, Dot, GameIcon, Skeleton, Text } from '@/components';
import {
  markOpened,
  markSeen,
  useNewForYou,
  type NewForYouItem,
} from '@/features/alerts/alertsApi';
import { useRequireAuth } from '@/features/auth/authGate';
import { coverUrl } from '@/features/catalog/igdbImages';
import { actionFor, waitingFor } from '@/features/inbox/groups';
import type { ListingTileData } from '@/features/listings/grid/ListingTile';
import { fitsConsole, onConsoles } from '@/features/listings/grid/worksOn';
import { useListingLabels } from '@/features/listings/grid/listingLabels';
import { useMyListings } from '@/features/listings/myListings';
import { listingToTile } from '@/features/listings/tileData';
import { useBrowsingLocation } from '@/features/location/browsingLocation';
import { useNews } from '@/features/news/news';
import { useMyConversations } from '@/features/offers/offersApi';
import { usePublicProfile } from '@/features/profile/usePublicProfile';
import { useDeal } from '@/features/refresh/useDeal';
import { useViewer } from '@/features/search/useViewer';
import { useWantToggle } from '@/features/wantlist/useWantToggle';
import { WantButton } from '@/features/wantlist/WantButton';
import { useWantlist } from '@/features/wantlist/wantlistApi';
import { currentLanguage, formatNumber, isolate } from '@/i18n';

import { GoldLine, Shelf } from './cards';
import { Closable } from './Closable';
import { SHELF_SIZE, useHomeListings, useMatchFeed, type FeedKind, type MatchTile } from './feeds';
import { useHomeConsole } from './homeConsole';
import { useListingsByIds, useWantedNearYou } from './homeData';
import { NameStageContext } from './ScrollingName';
import { useHeld, useStill } from './still';

/** Pulling Home down (#208): asks for new listings, then shows other ones. */
export type HomeHandle = { load: () => Promise<unknown>; deal: () => void };

/**
 * Home (PRD W3, #22), real data only (PRD §1.2), the most useful first: what waits for the user, the best swap, games
 * for them, then new listings, bargains and genres around. Guests start with what WeLoot is. Each game shows
 * once (more copies of it are counted on its card, #204), at most five parts, and the console chosen on top applies to all of them.
 */
export function HomeScreen({ ref }: { ref?: Ref<HomeHandle> }) {
  const { t } = useTranslation();
  const router = useRouter();
  const viewer = useViewer();
  const want = useWantToggle();
  const stage = useContext(NameStageContext);
  const { uid } = viewer;
  const hasArea = useBrowsingLocation((s) => s.location !== null);
  const platform = useHomeConsole((s) => s.platform);
  const fits = (item: ListingTileData) => platform === null || fitsConsole(item, platform);
  /** An older console's copy says it works on the one chosen above, or the one it's wanted for. */
  const told = <T extends ListingTileData>(item: T) =>
    onConsoles(item, [platform ?? want.wishFor(item.igdbGameId, item.platform)?.platform]);

  const livePerfect = useMatchFeed('perfect', SHELF_SIZE);
  const liveWanted = useMatchFeed('wanted', SHELF_SIZE);
  const perfect = useHeld(livePerfect, signOf(livePerfect), uid);
  const wanted = useHeld(liveWanted, signOf(liveWanted), uid);
  const focused = useIsFocused();
  const alerts = useAlertTiles(uid, focused);
  const { deal, next } = useDeal();
  const best = perfect?.find((tile) => fits(tile) && tile.mine) ?? null;
  const forYou =
    perfect && wanted && alerts.tiles
      ? unique([...alerts.tiles, ...dealt([...perfect, ...wanted], deal, (tile) => tile.id)])
          .filter((tile) => fits(tile) && tile.id !== best?.id)
          .slice(0, SHELF_SIZE)
      : null;
  const isNew = useHomeNews(uid, focused, {
    // Once all three are known: the best swap is one of the games.
    tiles: forYou ? [...(best ? [best] : []), ...forYou] : null,
    found: alerts.unseen,
    perfect,
  });
  const { around, reload, known, copiesOf } = useHomeListings(
    platform,
    new Set([...(best ? [best.id] : []), ...(forYou ?? []).map((tile) => tile.id)]),
    deal,
  );
  useImperativeHandle(ref, () => ({
    load: reload,
    deal: () => {
      useStill.getState().release();
      const mine = forYou ?? [];
      next(
        [
          ...mine.map((tile) => tile.id),
          ...copiesOf([...(around?.latest ?? []), ...(around?.bargains ?? [])]),
        ],
        [...known, ...[...(perfect ?? []), ...(wanted ?? [])].map((tile) => tile.id)],
      );
    },
  }));

  const open = (item: ListingTileData) => {
    alerts.opened(item.id);
    useNews.getState().openFresh(item.id);
    if ((item.copies ?? 1) > 1) {
      router.push({
        pathname: '/copies/[id]',
        params: { id: String(item.igdbGameId), platform: item.platform, title: item.gameTitle },
      });
      return;
    }
    router.push({ pathname: '/listings/[id]', params: { id: item.id } });
  };
  const seeAll = (kind: FeedKind) => () =>
    router.push({
      pathname: '/feed/[kind]',
      params: { kind, ...(platform ? { platform } : {}) },
    });
  const shelf = {
    onPressItem: open,
    onMove: () => stage?.hush(),
    onStill: () => stage?.settled(),
    renderWantButton: (item: ListingTileData) => (
      <WantButton
        wanted={want.isWanted(item.igdbGameId, item.platform)}
        title={item.gameTitle}
        onPress={() =>
          want.toggle({
            igdbGameId: item.igdbGameId,
            platform: item.platform,
            gameTitle: item.gameTitle,
            coverImageId: item.coverImageId,
          })
        }
        testID={`want-${item.id}`}
      />
    ),
  };
  const matchesLeft = (wanted ?? []).some(fits) ? 'wanted' : perfect?.some(fits) ? 'perfect' : null;
  const nothing = around !== null && around.latest.length === 0 && around.bargains.length === 0;

  return (
    <View className="gap-6" testID="home-feed">
      <Consoles />
      {uid ? (
        <>
          <WaitingForYou me={uid} />
          <QuickMatchCard />
          {perfect === null ? (
            <Skeleton className="mx-4 h-[300px] rounded-card" />
          ) : best ? (
            <BestSwap tile={best} isNew={isNew(best.id)} onOpen={() => open(best)} />
          ) : platform === null ? (
            <NextStep uid={uid} />
          ) : null}
          <Shelf
            {...shelf}
            title={t('home.forYou')}
            // Matches come in a moment; a row that may turn out empty doesn't hold a place meanwhile.
            items={(forYou ?? []).map((tile) => ({ ...told(tile), isNew: isNew(tile.id) }))}
            onSeeAll={matchesLeft ? seeAll(matchesLeft) : undefined}
            testID="home-for-you"
          />
        </>
      ) : (
        <>
          <Join />
          <QuickMatchCard />
        </>
      )}
      <Shelf
        {...shelf}
        title={t(hasArea ? 'home.new.title' : 'home.new.titleAnywhere')}
        items={around?.latest.map(told) ?? null}
        onSeeAll={seeAll('new')}
        testID="home-new"
      />
      <Shelf
        {...shelf}
        layout="list"
        title={t('home.categories.bargains')}
        items={(around?.bargains ?? []).map(told)}
        onSeeAll={seeAll('bargains')}
        testID="home-bargains"
      />
      {nothing ? <NothingHere /> : null}
      {uid ? <WantedNearYou /> : null}
      {around && around.genres.length > 0 ? (
        <View className="gap-2.5 px-4" testID="home-genres">
          <Text variant="heading">{t('home.genres')}</Text>
          <View className="flex-row flex-wrap gap-2">
            {around.genres.map((genre) => (
              <Chip
                key={genre}
                label={t(`genres.${genre}`)}
                icon={genre}
                onPress={seeAll(genre)}
                testID={`home-genre-${genre}`}
              />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** The way into Quick Match (#181). Guests sign in first: the answers need somewhere to go. */
function QuickMatchCard() {
  const { t } = useTranslation();
  const router = useRouter();
  const requireAuth = useRequireAuth();
  const isNew = useNews((s) => s.ready && !s.quickMatch);
  return (
    <Closable suggestion="quickMatch" title={t('quickMatch.title')}>
      <Pressable
        accessibilityRole="button"
        onPress={() => requireAuth('wantlist', () => router.push('/quick-match'))}
        className="active:opacity-80"
        testID="home-quick-match"
      >
        <Card className="flex-row items-center gap-3.5 border-primary p-3.5 pe-11">
          <View>
            <GameIcon name="trade" size={40} />
            {isNew ? <Dot className="absolute -end-1 -top-1" testID="new-quick-match" /> : null}
          </View>
          <View className="flex-1">
            <Text variant="heading" tone="accent">
              {t('quickMatch.title')}
            </Text>
            <Text variant="caption" tone="secondary">
              {t('quickMatch.cardBody')}
            </Text>
          </View>
        </Card>
      </Pressable>
    </Closable>
  );
}

/** Which games, and what's given for them. */
const signOf = (tiles: readonly MatchTile[] | null) =>
  (tiles ?? []).map((tile) => `${tile.id}:${tile.mine?.id ?? ''}`).join();

function unique<T extends { id: string }>(items: readonly T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => !seen.has(item.id) && seen.add(item.id));
}

/** Everything on Home for one console, or all. Remembered. */
function Consoles() {
  const { t } = useTranslation();
  const { platform, setPlatform } = useHomeConsole();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerClassName="gap-2 px-4"
      accessibilityLabel={t('home.consoles')}
      testID="home-consoles"
    >
      <Chip
        label={t('home.allConsoles')}
        selected={platform === null}
        onPress={() => setPlatform(null)}
        testID="home-console-all"
      />
      {PLATFORM_KEYS.map((key) => (
        <Chip
          key={key}
          label={PLATFORMS[key].label}
          selected={platform === key}
          onPress={() => setPlatform(platform === key ? null : key)}
          testID={`home-console-${key}`}
        />
      ))}
    </ScrollView>
  );
}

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

/** Listings the user's alerts and stash found (PRD W8), newest first; showing them marks them as seen. */
function useAlertTiles(uid: string | undefined, focused: boolean) {
  const language = currentLanguage();
  const browsing = useBrowsingLocation((s) => s.location);
  const found = useNewForYou(uid);
  const live = uid && found.status === 'ready' ? found.items : null;
  const items =
    useHeld(live, (live ?? NONE).map((i) => `${i.listingId}:${i.seenAt ? 1 : 0}`).join(), uid) ??
    NONE;
  const listings = useListingsByIds(items.map((item) => item.listingId));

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

/** Offers to answer, swaps to confirm and swaps to rate; hidden when there are none. */
function WaitingForYou({ me }: { me: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const waiting = waitingFor(useMyConversations(me) ?? [], me);
  const first = waiting[0];
  const profile = usePublicProfile(first?.participants.find((p) => p !== me));
  if (!first) return null;
  const name = profile.status === 'ready' ? profile.profile.username : t('chat.someone');
  const more = waiting.length - 1;
  return (
    <GoldLine
      title={t(`inbox.line.${actionFor(first, me) ?? 'needsAction'}`)}
      body={
        more > 0
          ? t('home.waiting.more', { more: formatNumber(more, currentLanguage()) })
          : `${isolate(name)} · ${isolate(first.listingTitle ?? t('inbox.aGame'))}`
      }
      coverImageId={first.listingCoverImageId}
      action={t('home.waiting.open')}
      onPress={() =>
        more > 0
          ? router.push('/inbox')
          : router.push({ pathname: '/conversations/[id]', params: { id: first.id } })
      }
      testID="home-waiting"
    />
  );
}

function SwapSide({
  title,
  game,
  coverImageId,
}: {
  title: string;
  game: string;
  coverImageId: string | undefined;
}) {
  return (
    <View className="flex-1 items-center gap-1.5">
      <Text variant="caption" tone="secondary" numberOfLines={1}>
        {title}
      </Text>
      <View className="aspect-[3/4] w-full overflow-hidden rounded-[12px] bg-surface-raised">
        {coverImageId ? (
          <Image
            source={coverUrl(coverImageId, 'cover_big')}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
          />
        ) : null}
      </View>
      <Text className="text-center font-medium" numberOfLines={2}>
        {game}
      </Text>
    </View>
  );
}

/** The best perfect match, as the swap it is: my game for theirs. */
function BestSwap({
  tile,
  isNew,
  onOpen,
}: {
  tile: MatchTile;
  isNew: boolean;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const requireAuth = useRequireAuth();
  const { distance } = useListingLabels(tile);
  const owner = usePublicProfile(tile.ownerId);
  const name = owner.status === 'ready' ? owner.profile.username : t('chat.someone');
  if (!tile.mine) return null;
  return (
    <View className="gap-2.5 px-4" testID="home-best-swap">
      <View className="flex-row items-center gap-2">
        <Text variant="heading">{t('home.swap.title')}</Text>
        {isNew ? <Dot testID="new-best-swap" /> : null}
      </View>
      <Card className="gap-2.5 p-3.5">
        <Pressable
          accessibilityRole="button"
          onPress={onOpen}
          className="flex-row items-start gap-2 active:opacity-80"
          testID="home-best-swap-open"
        >
          <SwapSide
            title={t('home.swap.yours')}
            game={tile.mine.gameTitle}
            coverImageId={tile.mine.coverImageId}
          />
          <View className="self-center">
            <GameIcon name="trade" size={38} />
          </View>
          <SwapSide
            title={t('home.swap.theirs', { name: isolate(name) })}
            game={tile.gameTitle}
            coverImageId={tile.coverImageId}
          />
        </Pressable>
        <Text variant="caption" tone="secondary" className="text-center">
          {[t('home.swap.why'), tile.areaName && isolate(tile.areaName), distance]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        <Button
          size="lg"
          label={t('home.swap.cta')}
          onPress={() =>
            requireAuth('offer', () =>
              router.push({ pathname: '/offer/[listingId]', params: { listingId: tile.id } }),
            )
          }
          testID="home-best-swap-offer"
        />
      </Card>
    </View>
  );
}

/** No swap yet: what's missing for one, a game to give or a game to want. */
function NextStep({ uid }: { uid: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const mine = useMyListings(uid);
  const wants = useWantlist(uid);
  const ready = mine.status === 'ready' && wants.status === 'ready';
  const live = ready
    ? {
        listed: mine.listings.some((l) => l.status === 'active'),
        wants: wants.items.length > 0,
      }
    : null;
  const now = useHeld(live, `${live?.listed}:${live?.wants}`, uid);
  if (!now || (now.listed && now.wants)) return null;
  const { listed } = now;
  const step = listed
    ? {
        suggestion: 'want' as const,
        title: t('home.swap.wantTitle'),
        body: t('home.swap.wantBody'),
        label: t('home.wantedStep'),
        go: () => router.push('/search'),
      }
    : {
        suggestion: 'add' as const,
        title: t('home.swap.addTitle'),
        body: t('home.swap.addBody'),
        label: t('home.listGame'),
        go: () => router.push('/add'),
      };
  return (
    <Closable suggestion={step.suggestion} title={step.title}>
      <Card className="gap-3 p-4" testID="home-next-step">
        <Text variant="heading" className="pe-8">
          {step.title}
        </Text>
        <Text tone="secondary">{step.body}</Text>
        <Button label={step.label} onPress={step.go} testID="home-next-step-go" />
      </Card>
    </Closable>
  );
}

/** What WeLoot is, for whoever hasn't joined. */
function Join() {
  const { t } = useTranslation();
  const requireAuth = useRequireAuth();
  return (
    <Closable suggestion="join" title={t('home.join.title')} onGold>
      <View className="gap-2 rounded-card bg-primary p-4" testID="home-join">
        <Text variant="heading" className="pe-8 text-[31px] leading-[33px] text-on-primary">
          {t('home.join.title')}
        </Text>
        <Text className="text-on-primary">{t('home.join.body')}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => requireAuth('profile', () => undefined)}
          className="mt-1 h-[52px] items-center justify-center rounded-button bg-on-primary active:opacity-80"
          testID="home-join-cta"
        >
          <Text variant="subheading" className="text-[25px] leading-[27px]">
            {t('home.join.cta')}
          </Text>
        </Pressable>
      </View>
    </Closable>
  );
}

/** Nothing around, or nothing for the chosen console: a way on. */
function NothingHere() {
  const { t } = useTranslation();
  const router = useRouter();
  const { platform, setPlatform } = useHomeConsole();
  return (
    <Card className="mx-4 gap-3 p-4" testID="home-nothing">
      <Text tone="secondary">
        {platform
          ? t('home.nothing', { platform: isolate(PLATFORMS[platform].label) })
          : t('home.new.empty')}
      </Text>
      <Button
        variant="secondary"
        label={t(platform ? 'home.everything' : 'home.listGame')}
        onPress={() => (platform ? setPlatform(null) : router.push('/add'))}
        testID="home-nothing-go"
      />
    </Card>
  );
}

/** "4 people near you want Zelda (Switch)": real counts for the games the user has listed; hidden without any. */
function WantedNearYou() {
  const { t } = useTranslation();
  const viewer = useViewer();
  const language = currentLanguage();
  const browsing = useBrowsingLocation((s) => s.location);
  const state = useWantedNearYou(
    viewer.uid,
    browsing ? { lat: browsing.lat, lng: browsing.lng, radiusKm: viewer.radiusKm } : null,
  );
  if (state.status !== 'ready' || state.value.length === 0) return null;
  return (
    <View className="gap-2.5 px-4" testID="home-wanted-near">
      <Text variant="heading">{t('home.wantedNear.title')}</Text>
      <Card className="gap-2.5 p-4">
        {state.value.map((game) => (
          <Text
            key={`${game.igdbGameId}_${game.platform}`}
            testID={`wanted-near-${game.igdbGameId}_${game.platform}`}
          >
            {t('home.wantedNear.line', {
              count: formatNumber(game.count, language),
              title: game.gameTitle,
              platform: PLATFORMS[game.platform].label,
            })}
          </Text>
        ))}
      </Card>
    </View>
  );
}
