import { Timestamp, type Firestore } from 'firebase-admin/firestore';

import {
  gameSchema,
  offerSchema,
  PLATFORM_KEYS,
  PLATFORMS,
  wantlistItemSchema,
  type BoardGame,
  type CountedGame,
  type HomeBoards,
} from '@weloot/shared';

import { igdbGameSchema, INCLUDED_GAME_TYPES } from '../catalog/catalogSync';
import type { IgdbClient } from '../catalog/igdbClient';

// What Home says about all of WeLoot (owner, 2027-01-01): what just came out, what's swapped most and what's wanted
// most. Worked out once a night into one document, so Home reads one however many people there are. Real counts only
// (PRD §1.2), of games and never of people.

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

/** Most swapped and most wanted. */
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
  const swaps = offers.docs.flatMap((doc) => {
    const offer = offerSchema.safeParse(doc.data());
    // A sale isn't a swap.
    if (!offer.success || !offer.data.itemsFrom.length || !offer.data.itemsTo.length) return [];
    // The same two people swapping a game back and forth count once.
    const by = [offer.data.fromUid, offer.data.toUid].sort().join('_');
    return Object.values(offer.data.items).map(({ igdbGameId }) => ({ igdbGameId, by }));
  });
  const wishes = wants.docs.flatMap((doc) => {
    // Other lists are called `items` too.
    const owner = doc.ref.parent.parent;
    const want = wantlistItemSchema.safeParse(doc.data());
    return owner?.parent.id === 'wantlist' && want.success
      ? [{ igdbGameId: want.data.igdbGameId, by: owner.id }]
      : [];
  });
  const board: Pick<HomeBoards, 'swapped' | 'wanted'> = {
    swapped: await topOf(db, swaps, MIN_SWAPS),
    wanted: await topOf(db, wishes, MIN_WANTS),
  };
  await boards(db).set(board, { merge: true });
  return { swapped: board.swapped.length, wanted: board.wanted.length };
}
