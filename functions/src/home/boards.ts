import { Timestamp, type Firestore } from 'firebase-admin/firestore';

import {
  gameSchema,
  offerSchema,
  PLATFORM_KEYS,
  PLATFORMS,
  userProfileSchema,
  wantlistItemSchema,
  type BoardGame,
  type CountedGame,
  type HomeBoards,
} from '@weloot/shared';

import { igdbGameSchema, INCLUDED_GAME_TYPES } from '../catalog/catalogSync';
import type { IgdbClient } from '../catalog/igdbClient';

// What Home says about all of WeLoot (owner, 2027-01-01): what just came out, what's swapped most and what's wanted
// most, and who swaps most. Worked out once a night into one document, so Home reads one however many people there are. Real counts only
// (PRD §1.2).

const DAY_MS = 24 * 60 * 60 * 1000;
/** Games on a board. */
export const BOARD_SIZE = 5;
/** Fewer columns than this isn't a chart. */
const MIN_COLUMNS = 3;
/** "Came out lately". */
const RELEASED_DAYS = 120;
/** Swaps this recent count. */
const SWAPPED_DAYS = 90;
/** Each game on the swapped board changed hands at least this often. */
export const MIN_SWAPS = 3;
/** And at least this many people want each on the wanted one: two could be friends. */
export const MIN_WANTS = 3;
/** People on the traders' board: three on the podium and seven below it. */
export const TRADERS_SIZE = 10;
/** With this many different people each. */
export const MIN_PARTNERS = 3;
/** Once rated, no lower than this. */
const MIN_RATING = 4;
/** The latest ones that are read a night, however many there are (docs/COSTS.md). */
export const READ_MAX = 1000;

const boards = (db: Firestore) => db.collection('config').doc('home');

/** The games as the catalog has them: one that isn't there, or has no cover, is left out. */
async function gamesOf(db: Firestore, ids: readonly number[]): Promise<BoardGame[]> {
  if (ids.length === 0) return [];
  const docs = await db.getAll(...ids.map((id) => db.collection('games').doc(String(id))));
  return docs.flatMap((doc) => {
    const game = gameSchema.safeParse(doc.data());
    if (!game.success || !game.data.coverImageId) return [];
    const { title, platforms, coverImageId } = game.data;
    return [{ igdbGameId: Number(doc.id), title, platforms, coverImageId }];
  });
}

/** What IGDB's users waited for most among the last months' releases, then what they rated most, newest first. */
export async function saveReleasedBoard(
  client: IgdbClient,
  db: Firestore,
  now = Date.now(),
): Promise<number> {
  const seconds = (ms: number) => Math.floor(ms / 1000);
  const where = [
    `platforms = (${PLATFORM_KEYS.map((key) => PLATFORMS[key].igdbId).join(',')})`,
    `game_type = (${INCLUDED_GAME_TYPES.join(',')})`,
    `first_release_date > ${seconds(now - RELEASED_DAYS * DAY_MS)}`,
    `first_release_date <= ${seconds(now)}`,
    'cover != null',
  ].join(' & ');
  const released = new Map<number, number>();
  for (const known of ['hypes', 'total_rating_count']) {
    const rows = await client.query(
      'games',
      `fields id,first_release_date; where ${where} & ${known} > 0; sort ${known} desc; limit ${BOARD_SIZE * 2};`,
    );
    for (const row of rows) {
      const game = igdbGameSchema.pick({ id: true, first_release_date: true }).safeParse(row);
      if (game.success && !released.has(game.data.id))
        released.set(game.data.id, game.data.first_release_date ?? 0);
    }
  }
  const found = (await gamesOf(db, [...released.keys()])).slice(0, BOARD_SIZE);
  found.sort((a, b) => (released.get(b.igdbGameId) ?? 0) - (released.get(a.igdbGameId) ?? 0));
  const board: Pick<HomeBoards, 'released'> = {
    released: found.length < MIN_COLUMNS ? [] : found,
  };
  await boards(db).set(board, { merge: true });
  return board.released.length;
}

/** Counts each person (or pair) once for a game, and keeps the top games that have enough. */
async function topOf(
  db: Firestore,
  counted: readonly { igdbGameId: number; by: string }[],
  min: number,
): Promise<CountedGame[]> {
  const people = new Map<number, Set<string>>();
  for (const { igdbGameId, by } of counted)
    people.set(igdbGameId, (people.get(igdbGameId) ?? new Set()).add(by));
  const top = [...people]
    .map(([id, { size }]) => ({ id, count: size }))
    .filter(({ count }) => count >= min)
    .sort((a, b) => b.count - a.count || a.id - b.id)
    // A few more, for those the catalog has no cover of.
    .slice(0, BOARD_SIZE * 2);
  const counts = new Map(top.map(({ id, count }) => [id, count]));
  const games = (
    await gamesOf(
      db,
      top.map(({ id }) => id),
    )
  )
    .map((game) => ({ ...game, count: counts.get(game.igdbGameId) ?? 0 }))
    .slice(0, BOARD_SIZE);
  return games.length < MIN_COLUMNS ? [] : games;
}

/**
 * Who swapped or sold with the most people. Different people rather than swaps, so two friends can't climb it between
 * them; equal ones by their rating. Nobody rated badly, and no deleted account.
 */
async function topTraders(
  db: Firestore,
  deals: readonly { fromUid: string; toUid: string }[],
): Promise<HomeBoards['traders']> {
  const partners = new Map<string, Set<string>>();
  for (const { fromUid, toUid } of deals)
    for (const [one, other] of [
      [fromUid, toUid],
      [toUid, fromUid],
    ] as const)
      partners.set(one, (partners.get(one) ?? new Set()).add(other));
  const top = [...partners]
    .map(([userId, { size }]) => ({ userId, count: size }))
    .filter(({ count }) => count >= MIN_PARTNERS)
    .sort((a, b) => b.count - a.count || a.userId.localeCompare(b.userId))
    // More than fit, for those who are left out.
    .slice(0, TRADERS_SIZE * 3);
  if (top.length < MIN_COLUMNS) return [];
  const docs = await db.getAll(...top.map(({ userId }) => db.collection('users').doc(userId)));
  const ratings = new Map(
    docs.flatMap((doc) => {
      const profile = userProfileSchema.safeParse(doc.data());
      if (!profile.success || profile.data.deletedAt) return [];
      const { ratingAvg, ratingCount } = profile.data;
      return ratingCount > 0 && ratingAvg < MIN_RATING ? [] : [[doc.id, ratingAvg] as const];
    }),
  );
  const traders = top
    .filter(({ userId }) => ratings.has(userId))
    .sort(
      (a, b) => b.count - a.count || (ratings.get(b.userId) ?? 0) - (ratings.get(a.userId) ?? 0),
    )
    .slice(0, TRADERS_SIZE);
  return traders.length < MIN_COLUMNS ? [] : traders;
}

/** Most swapped, most wanted and top traders. */
export async function saveCountBoards(db: Firestore, now = Date.now()) {
  const [offers, wants] = await Promise.all([
    db
      .collectionGroup('offers')
      .where('deal.status', '==', 'completed')
      .where('deal.completedAt', '>', Timestamp.fromMillis(now - SWAPPED_DAYS * DAY_MS))
      .orderBy('deal.completedAt', 'desc')
      .limit(READ_MAX)
      .get(),
    db.collectionGroup('items').orderBy('createdAt', 'desc').limit(READ_MAX).get(),
  ]);
  const deals = offers.docs.flatMap((doc) => {
    const offer = offerSchema.safeParse(doc.data());
    return offer.success ? [offer.data] : [];
  });
  const swaps = deals.flatMap(({ fromUid, toUid, itemsFrom, itemsTo, items }) => {
    // A sale isn't a swap.
    if (!itemsFrom.length || !itemsTo.length) return [];
    // The same two people swapping a game back and forth count once.
    const by = [fromUid, toUid].sort().join('_');
    return Object.values(items).map(({ igdbGameId }) => ({ igdbGameId, by }));
  });
  const wishes = wants.docs.flatMap((doc) => {
    // Other lists are called `items` too.
    const owner = doc.ref.parent.parent;
    const want = wantlistItemSchema.safeParse(doc.data());
    return owner?.parent.id === 'wantlist' && want.success
      ? [{ igdbGameId: want.data.igdbGameId, by: owner.id }]
      : [];
  });
  const board: Pick<HomeBoards, 'swapped' | 'wanted' | 'traders'> = {
    swapped: await topOf(db, swaps, MIN_SWAPS),
    wanted: await topOf(db, wishes, MIN_WANTS),
    traders: await topTraders(db, deals),
  };
  await boards(db).set(board, { merge: true });
  return {
    swapped: board.swapped.length,
    wanted: board.wanted.length,
    traders: board.traders.length,
  };
}
