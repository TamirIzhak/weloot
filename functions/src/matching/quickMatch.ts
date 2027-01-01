import type { Firestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';

import {
  distanceKm,
  gameSchema,
  libraryItemSchema,
  listingSchema,
  playsOn,
  PLAYS_OLDER,
  QUICK_MATCH_ROUND,
  quickMatchInputSchema,
  quickMatchStateSchema,
  quickMatchSwapsInputSchema,
  wantlistItemSchema,
  wantsListing,
  type Game,
  type GameCopy,
  type LibraryItem,
  type ListingDoc,
  type PlatformKey,
  type PossibleSwap,
  type QuickMatchCard,
  type QuickMatchReason,
  type QuickMatchResult,
  type QuickMatchSwapsResult,
  type WantedNearYouInput,
  type WantlistItem,
} from '@weloot/shared';

import { gameKey, seriesKey, shuffled } from './titles';
import { placesOf } from './lists';
import { MIN_WANTED_RADIUS_KM } from './wantedNearYou';

// Quick Match (#181): one game at a time, "want it / have it / not for me". The games come from our own data only (no
// paid searches), and only counts of people leave the server, never who.

/** Newest listings and wishes looked at: what's around now, at a bounded price per call. */
const RECENT = 300;
/** They're shared by everyone's rounds for this long. */
const RECENT_MS = 5 * 60_000;
/** Games of the user's that similar ones are looked up for. */
const SEEDS = 10;
/** Candidates read from the catalog for one round: some are on other consoles. */
const CANDIDATES = QUICK_MATCH_ROUND * 5;
/** Games they last said no to whose other editions stay away too: each is read for its title. */
const HIDDEN_TITLES = 40;
/** Wants checked for swaps, newest first, and swaps shown. */
const WANTS_CHECKED = 30;
const SWAPS_SHOWN = 10;

type Point = { lat: number; lng: number };
type Offer = ListingDoc & { id: string };
type Wish = WantlistItem & { userId: string; places: Point[] };
type Recent = { offers: Offer[]; wishes: Wish[] };

async function recentWishes(db: Firestore): Promise<Wish[]> {
  const snapshot = await db
    .collectionGroup('items')
    .orderBy('createdAt', 'desc')
    .limit(RECENT)
    .get();
  const wishes = snapshot.docs.flatMap((d) => {
    // Alerts and matches are `items` too.
    const owner = d.ref.parent.parent;
    const parsed = wantlistItemSchema.safeParse(d.data());
    return owner?.parent.id === 'wantlist' && parsed.success
      ? [{ ...parsed.data, userId: owner.id }]
      : [];
  });
  const users = [...new Set(wishes.map((w) => w.userId))];
  const places = new Map(
    await Promise.all(users.map(async (uid) => [uid, await placesOf(db, uid)] as const)),
  );
  return wishes.map((wish) => ({ ...wish, places: places.get(wish.userId) ?? [] }));
}

async function loadRecent(db: Firestore): Promise<Recent> {
  const [listings, wishes] = await Promise.all([
    db.collection('listings').orderBy('createdAt', 'desc').limit(RECENT).get(),
    recentWishes(db).catch((error: unknown) => {
      // E.g. its index is still being built after a deploy: the other games can go on.
      logger.warn('quickMatch: no wishes', { error: String(error) });
      return [];
    }),
  ]);
  const offers = listings.docs.flatMap((d) => {
    const parsed = listingSchema.safeParse(d.data());
    return parsed.success && parsed.data.status === 'active' ? [{ ...parsed.data, id: d.id }] : [];
  });
  return { offers, wishes };
}

const cache = new WeakMap<Firestore, { at: number; recent: Promise<Recent> }>();
function recentOf(db: Firestore, maxAgeMs: number): Promise<Recent> {
  const known = cache.get(db);
  if (known && Date.now() - known.at < maxAgeMs) return known.recent;
  const recent = loadRecent(db);
  cache.set(db, { at: Date.now(), recent });
  recent.catch(() => cache.delete(db));
  return recent;
}

/** What the user has said so far: their wants, the games they have, what's not for them, and who to leave out. */
async function answersOf(db: Firestore, uid: string) {
  const [wants, library, listings, state, settings] = await Promise.all([
    db.collection('wantlist').doc(uid).collection('items').orderBy('createdAt', 'desc').get(),
    db.collection('library').doc(uid).collection('games').orderBy('createdAt', 'desc').get(),
    db.collection('listings').where('userId', '==', uid).where('status', '==', 'active').get(),
    db.collection('quickMatch').doc(uid).get(),
    db.collection('users').doc(uid).collection('private').doc('settings').get(),
  ]);
  const read = <T>(
    docs: { data(): unknown }[],
    schema: { safeParse(v: unknown): { success: boolean; data?: T } },
  ) =>
    docs.flatMap((d) => {
      const parsed = schema.safeParse(d.data());
      return parsed.success && parsed.data ? [parsed.data] : [];
    });
  const saved = quickMatchStateSchema.safeParse(state.data() ?? {});
  const skip = new Set([uid]);
  for (const field of ['blockedUserIds', 'blockedByUserIds']) {
    const value: unknown = settings.get(field);
    if (Array.isArray(value)) for (const other of value as string[]) skip.add(other);
  }
  return {
    wants: read<WantlistItem>(wants.docs, wantlistItemSchema),
    library: read<LibraryItem>(library.docs, libraryItemSchema),
    listings: read<ListingDoc>(listings.docs, listingSchema),
    hidden: saved.success ? saved.data.hidden : [],
    skip,
  };
}

const isNear = (near: WantedNearYouInput, places: readonly Point[]) =>
  places.some((place) => distanceKm(near, place) <= Math.max(MIN_WANTED_RADIUS_KM, near.radiusKm));

/** The user's console a game is asked about: one it was made for, or an older one's version that plays on theirs. */
function consoleFor(game: Game, mine: readonly PlatformKey[], offer?: GameCopy) {
  const own = mine.filter((key) => game.platforms.includes(key));
  // The console of a copy that's really around comes first.
  const offered = offer && own.find((key) => playsOn(offer, key));
  if (offered) return offered;
  if (own[0]) return own[0];
  return mine
    .flatMap((key) => {
      const older = PLAYS_OLDER[key];
      return older ? [{ key, older }] : [];
    })
    .find(
      ({ key, older }) =>
        game.platforms.includes(older) && playsOn({ platform: older, gameTitle: game.title }, key),
    )?.older;
}

/** Takes from each group in turn, so ten games in a row aren't there for the same reason. */
function mixed<T>(groups: { from: T[]; each: number }[]): T[] {
  const queues = groups.map(({ from, each }) => ({ from: [...from], each }));
  const out: T[] = [];
  while (queues.some((q) => q.from.length > 0)) {
    for (const q of queues) out.push(...q.from.splice(0, q.each));
  }
  return out;
}

type Deps = { db: Firestore; maxAgeMs?: number };
type Auth = CallableRequest['auth'];

function userOf(auth: Auth): string {
  if (!auth) {
    throw new HttpsError('unauthenticated', 'Sign in first', { reason: 'signInRequired' });
  }
  return auth.uid;
}

/**
 * The next round of games for a user, only on their consoles and never one they answered, want, have or list: games
 * people nearby offer, games people nearby want, games like theirs, and well-known ones. Each group is in random order, a
 * game comes in one edition only, and a series once a round while there are others.
 */
export async function handleQuickMatchGames(
  auth: Auth,
  data: unknown,
  { db, maxAgeMs = RECENT_MS }: Deps,
): Promise<QuickMatchResult> {
  const uid = userOf(auth);
  const input = quickMatchInputSchema.safeParse(data);
  if (!input.success) {
    throw new HttpsError('invalid-argument', 'Invalid input', { reason: 'invalidInput' });
  }
  const { platforms: mine, near } = input.data;
  const [answers, recent, wellKnown] = await Promise.all([
    answersOf(db, uid),
    recentOf(db, maxAgeMs),
    db.collection('system').doc('wellKnownGames').get(),
  ]);
  const done = new Set([
    ...input.data.answered,
    ...answers.hidden,
    ...[...answers.wants, ...answers.library, ...answers.listings].map((g) => g.igdbGameId),
  ]);

  const offers = near
    ? recent.offers.filter((o) => !answers.skip.has(o.userId) && isNear(near, [o.location]))
    : [];
  const wishes = near
    ? recent.wishes.filter((w) => !answers.skip.has(w.userId) && isNear(near, w.places))
    : [];

  // Games like some of the ones they want or have.
  const seeds = shuffled([...answers.wants, ...answers.library]).slice(0, SEEDS);
  const likes = new Map<number, string>();
  if (seeds.length > 0) {
    const docs = await db.getAll(
      ...seeds.map((g) => db.collection('games').doc(String(g.igdbGameId))),
    );
    for (const d of docs) {
      const game = gameSchema.safeParse(d.data());
      if (!game.success) continue;
      for (const id of game.data.similarGameIds) if (!likes.has(id)) likes.set(id, game.data.title);
    }
  }
  const ids: unknown = wellKnown.get('ids');
  const known = mixed(
    mine.map((key) => {
      const list: unknown = (ids as Record<string, unknown> | undefined)?.[key];
      return { from: Array.isArray(list) ? shuffled(list as number[]) : [], each: 1 };
    }),
  );

  const order: number[] = [];
  for (const id of mixed([
    {
      from: shuffled(offers.filter((o) => mine.some((k) => playsOn(o, k)))).map(
        (o) => o.igdbGameId,
      ),
      each: 3,
    },
    { from: shuffled(wishes).map((w) => w.igdbGameId), each: 2 },
    { from: shuffled([...likes.keys()]), each: 2 },
    { from: known, each: 2 },
  ])) {
    if (done.has(id)) continue;
    done.add(id);
    order.push(id);
    if (order.length === CANDIDATES) break;
  }
  if (order.length === 0) return { cards: [] };

  const wellKnownIds = new Set(known);
  const refs = (list: number[]) => list.map((id) => db.collection('games').doc(String(id)));
  const saidNo = answers.hidden.slice(-HIDDEN_TITLES);
  const [docs, noDocs] = await Promise.all([
    db.getAll(...refs(order)),
    saidNo.length > 0 ? db.getAll(...refs(saidNo), { fieldMask: ['title'] }) : [],
  ]);
  const titles = [
    ...[...answers.wants, ...answers.library, ...answers.listings].map((g) => g.gameTitle),
    ...noDocs.map((d) => d.get('title') as unknown),
  ];
  const seen = new Set(
    titles.flatMap((title) => (typeof title === 'string' ? gameKey(title) : [])),
  );
  const series = new Set<string>();
  const cards: QuickMatchCard[] = [];
  // Another game of a series that's already in the round: only when there's nothing else.
  const spare: QuickMatchCard[] = [];
  for (const d of docs) {
    if (cards.length === QUICK_MATCH_ROUND) break;
    const parsed = gameSchema.safeParse(d.data());
    if (!parsed.success) continue;
    const game = parsed.data;
    if (seen.has(gameKey(game.title))) continue;
    const igdbGameId = Number(d.id);
    const copies = offers.filter(
      (o) => o.igdbGameId === igdbGameId && mine.some((key) => playsOn(o, key)),
    );
    const platform = consoleFor(game, mine, copies[0]);
    if (!platform) continue;
    const people = (users: string[]) => new Set(users).size;
    // Counts are for the answer they'd give: copies that a wish for this console takes, wishes this copy answers.
    const offered = people(
      copies.filter((o) => wantsListing({ igdbGameId, platform }, o)).map((o) => o.userId),
    );
    const mineCopy = { igdbGameId, platform, gameTitle: game.title };
    const wanted = people(wishes.filter((w) => wantsListing(w, mineCopy)).map((w) => w.userId));
    const like = likes.get(igdbGameId);
    const reason: QuickMatchReason | null =
      offered > 0
        ? { kind: 'offered' }
        : wanted > 0
          ? { kind: 'wanted' }
          : like
            ? { kind: 'like', title: like }
            : wellKnownIds.has(igdbGameId)
              ? { kind: 'known' }
              : null;
    if (!reason) continue;
    seen.add(gameKey(game.title));
    const inSeries = seriesKey(game.title);
    (series.has(inSeries) ? spare : cards).push({
      igdbGameId,
      title: game.title,
      ...(game.coverImageId ? { coverImageId: game.coverImageId } : {}),
      platforms: game.platforms,
      platform,
      offered,
      wanted,
      reason,
    });
    series.add(inSeries);
  }
  return { cards: [...cards, ...spare].slice(0, QUICK_MATCH_ROUND) };
}

/**
 * Swaps the user's answers make possible: someone nearby offers a game they want for trade, and wants one they have
 * (in the library, which no one else sees, or listed). Says which game of theirs, never what else the other wants.
 */
export async function handleQuickMatchSwaps(
  auth: Auth,
  data: unknown,
  { db }: Deps,
): Promise<QuickMatchSwapsResult> {
  const uid = userOf(auth);
  const input = quickMatchSwapsInputSchema.safeParse(data);
  if (!input.success) {
    throw new HttpsError('invalid-argument', 'Invalid input', { reason: 'invalidInput' });
  }
  const { near } = input.data;
  const answers = await answersOf(db, uid);
  // A listed copy first: it can be offered right away.
  const have = [...answers.listings.filter((l) => l.isForTrade), ...answers.library];
  const wants = answers.wants.slice(0, WANTS_CHECKED);
  if (have.length === 0 || wants.length === 0) return { swaps: [] };

  const found = await Promise.all(
    [...new Set(wants.map((w) => w.igdbGameId))].map((id) =>
      db
        .collection('listings')
        .where('igdbGameId', '==', id)
        .where('status', '==', 'active')
        .limit(SWAPS_SHOWN * 2)
        .get(),
    ),
  );
  const offers = found
    .flatMap((snapshot) => snapshot.docs)
    .flatMap((d) => {
      const parsed = listingSchema.safeParse(d.data());
      return parsed.success && parsed.data.isForTrade ? [{ ...parsed.data, id: d.id }] : [];
    })
    .filter(
      (offer) =>
        !answers.skip.has(offer.userId) &&
        wants.some((want) => wantsListing(want, offer)) &&
        (!near || isNear(near, [offer.location])),
    );

  const theirWants = new Map<string, Promise<WantlistItem[]>>();
  const wantsOf = (owner: string) => {
    let wanted = theirWants.get(owner);
    if (!wanted) {
      wanted = db
        .collection('wantlist')
        .doc(owner)
        .collection('items')
        .get()
        .then((snapshot) =>
          snapshot.docs.flatMap((d) => {
            const parsed = wantlistItemSchema.safeParse(d.data());
            return parsed.success ? [parsed.data] : [];
          }),
        );
      theirWants.set(owner, wanted);
    }
    return wanted;
  };
  const swaps: PossibleSwap[] = [];
  for (const offer of offers) {
    if (swaps.length === SWAPS_SHOWN) break;
    const wanted = await wantsOf(offer.userId);
    const mine = have.find((game) => wanted.some((want) => wantsListing(want, game)));
    if (!mine) continue;
    const { igdbGameId, platform, gameTitle } = mine;
    swaps.push({ listingId: offer.id, mine: { igdbGameId, platform, gameTitle } });
  }
  return { swaps };
}
