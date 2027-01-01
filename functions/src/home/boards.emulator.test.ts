import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

import { homeBoardsSchema } from '@weloot/shared';

import { BOARD_SIZE, saveCountBoards, saveReleasedBoard, TRADERS_SIZE } from './boards';

jest.mock('firebase-functions', () => ({ logger: { info: jest.fn(), warn: jest.fn() } }));

const db = getFirestore(getApps()[0] ?? initializeApp());
const NOW = Date.UTC(2027, 0, 10);
const DAY = 86_400_000;
const NAMES = ['users', 'games', 'wantlist', 'alerts', 'conversations', 'config'];

async function clear() {
  for (const name of NAMES) await db.recursiveDelete(db.collection(name));
}
beforeEach(async () => {
  await clear();
  for (let id = 1; id <= 8; id++)
    await db.doc(`games/${id}`).set({
      title: `Game ${id}`,
      slug: `game-${id}`,
      platforms: ['ps5'],
      platformIds: [167],
      // The eighth has no cover.
      ...(id < 8 ? { coverImageId: `co${id}` } : {}),
      genres: [],
      altNames: [],
      similarGameIds: [],
      igdbUpdatedAt: 1,
    });
});
afterAll(clear);

const boards = async () => homeBoardsSchema.parse((await db.doc('config/home').get()).data());
const at = (daysAgo: number) => Timestamp.fromMillis(NOW - daysAgo * DAY);

const want = (uid: string, igdbGameId: number, list = 'wantlist') =>
  db.doc(`${list}/${uid}/items/${igdbGameId}_any`).set({
    igdbGameId,
    gameTitle: `Game ${igdbGameId}`,
    createdAt: at(1),
  });

let offers = 0;
async function swap(a: string, b: string, games: [number, number | null], daysAgo = 5) {
  const item = (ownerId: string, igdbGameId: number) => ({
    ownerId,
    igdbGameId,
    gameTitle: `Game ${igdbGameId}`,
    platform: 'ps5',
  });
  const [x, y] = games;
  const id = `o${++offers}`;
  await db.doc(`conversations/${a}_${b}/offers/${id}`).set({
    fromUid: a,
    toUid: b,
    itemsFrom: ['x'],
    itemsTo: y === null ? [] : ['y'],
    listingIds: ['x', 'y'],
    items: { x: item(a, x), ...(y === null ? {} : { y: item(b, y) }) },
    cashAgorot: y === null ? 5000 : 0,
    ...(y === null ? { cashPayerId: b } : {}),
    status: 'accepted',
    deal: {
      status: 'completed',
      confirmedBy: [a, b],
      fulfillmentMethod: 'in_person',
      agreedAt: at(daysAgo + 1),
      completedAt: at(daysAgo),
    },
    expiresAt: at(0),
    createdAt: at(daysAgo + 1),
    updatedAt: at(daysAgo),
  });
}

describe('most wanted', () => {
  it('counts each person once, and only from Wanted', async () => {
    for (const uid of ['a', 'b', 'c', 'd']) await want(uid, 1);
    for (const uid of ['a', 'b', 'c']) for (const game of [2, 3, 8]) await want(uid, game);
    for (const uid of ['a', 'b']) await want(uid, 4);
    await want('e', 4, 'alerts');
    await saveCountBoards(db, NOW);
    expect((await boards()).wanted.map((g) => [g.igdbGameId, g.count])).toEqual([
      [1, 4],
      [2, 3],
      [3, 3],
    ]);
  });

  it('is empty without enough games', async () => {
    for (const uid of ['a', 'b', 'c']) for (const game of [1, 2]) await want(uid, game);
    await saveCountBoards(db, NOW);
    expect((await boards()).wanted).toEqual([]);
  });
});

describe('most swapped', () => {
  it('counts a pair once, and neither sales nor old swaps', async () => {
    for (const [i, other] of ['b', 'c', 'd'].entries()) {
      await swap('a', other, [1, 2]);
      await swap('a', other, [3, 1], 10 + i);
      // Sales of a fourth game, and old swaps of a fifth.
      await swap('a', other, [4, null]);
      await swap('a', other, [5, 6], 200);
    }
    await swap('a', 'b', [1, 2]);
    await saveCountBoards(db, NOW);
    expect((await boards()).swapped.map((g) => [g.igdbGameId, g.count])).toEqual([
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
  });
});

describe('top traders', () => {
  const person = (uid: string, ratingAvg = 0, more: object = {}) =>
    db.doc(`users/${uid}`).set({
      username: `${uid}_name`,
      usernameLower: `${uid}_name`,
      ratingAvg,
      ratingCount: ratingAvg ? 2 : 0,
      completedTrades: 0,
      createdAt: at(100),
      updatedAt: at(1),
      ...more,
    });
  const traders = async () => (await boards()).traders.map((t) => [t.userId, t.count]);

  it('counts different people, sales too, and the better rated first among equals', async () => {
    await Promise.all([person('ann', 4.2), person('ben', 5), person('cat'), person('dan')]);
    for (const other of ['p1', 'p2', 'p3']) {
      await swap('ann', other, [1, null]);
      await swap('ben', other, [1, 2]);
    }
    for (const other of ['p4', 'p5', 'p6', 'p7']) await swap(other, 'cat', [1, 2]);
    // Two people only, again and again.
    for (let i = 0; i < 5; i++) await swap('dan', i % 2 ? 'q1' : 'q2', [1, 2]);
    await saveCountBoards(db, NOW);
    expect(await traders()).toEqual([
      ['cat', 4],
      ['ben', 3],
      ['ann', 3],
    ]);
  });

  it('leaves out the badly rated and the deleted, and stops at ten', async () => {
    const names = Array.from({ length: 13 }, (_, i) => `t${String(i).padStart(2, '0')}`);
    await Promise.all(
      names.map((uid, i) => person(uid, i === 0 ? 2 : 0, i === 1 ? { deletedAt: at(1) } : {})),
    );
    await Promise.all(
      names.flatMap((uid) => ['x', 'y', 'z'].map((o) => swap(uid, `${uid}${o}`, [1, 2]))),
    );
    await saveCountBoards(db, NOW);
    expect(await traders()).toHaveLength(TRADERS_SIZE);
    expect((await traders()).map(([uid]) => uid)).toEqual(names.slice(2, 12));
  });

  it('is empty without enough of them', async () => {
    await person('ann');
    for (const other of ['p1', 'p2', 'p3']) await swap('ann', other, [1, 2]);
    await saveCountBoards(db, NOW);
    expect(await traders()).toEqual([]);
  });
});

describe('came out lately', () => {
  const client = (...answers: unknown[][]) => {
    const query = jest.fn(async (endpoint: string, body: string) => {
      void endpoint;
      void body;
      return answers.shift() ?? [];
    });
    return { query };
  };
  const row = (id: number, daysAgo: number) => ({
    id,
    first_release_date: Math.floor((NOW - daysAgo * DAY) / 1000),
  });

  it('keeps the best known, newest first, and leaves the other boards as they were', async () => {
    for (const uid of ['a', 'b', 'c']) for (const game of [1, 2, 3]) await want(uid, game);
    await saveCountBoards(db, NOW);
    const igdb = client([row(3, 40), row(1, 10), row(8, 2), row(99, 1)], [row(1, 10), row(2, 20)]);
    await saveReleasedBoard(igdb, db, NOW);
    const saved = await boards();
    expect(saved.released.map((g) => g.igdbGameId)).toEqual([1, 2, 3]);
    expect(saved.wanted).toHaveLength(3);
    expect(igdb.query.mock.calls[0]?.[1]).toContain(`first_release_date <= ${NOW / 1000}`);
  });

  it('has at most a board of them', async () => {
    await saveReleasedBoard(client([1, 2, 3, 4, 5, 6, 7].map((id) => row(id, id))), db, NOW);
    expect((await boards()).released).toHaveLength(BOARD_SIZE);
  });
});
