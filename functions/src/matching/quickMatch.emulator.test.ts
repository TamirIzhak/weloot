import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import type { CallableRequest } from 'firebase-functions/v2/https';

import { saveWellKnownGames } from '../catalog/catalogSync';
import { handleQuickMatchGames, handleQuickMatchSwaps } from './quickMatch';

jest.mock('firebase-functions', () => ({ logger: { warn: jest.fn(), info: jest.fn() } }));
jest.mock('firebase-functions/v2/https', () => jest.requireActual('../testing/https'));

const db = getFirestore(getApps()[0] ?? initializeApp());
const user = (uid: string) =>
  ({ uid, token: {}, rawToken: 'raw' }) as unknown as CallableRequest['auth'];
const now = Timestamp.fromMillis(Date.UTC(2026, 11, 30));
const TEL_AVIV = { lat: 32.08, lng: 34.78 };
const HAIFA = { lat: 32.79, lng: 34.99 };
const NEAR = { ...TEL_AVIV, radiusKm: 25 };

async function game(id: number, title: string, platforms: string[], similarGameIds: number[] = []) {
  await db.doc(`games/${id}`).set({
    title,
    slug: `g${id}`,
    platforms,
    platformIds: [],
    coverImageId: `co${id}`,
    genres: [],
    altNames: [],
    similarGameIds,
    igdbUpdatedAt: 1,
  });
}
async function offer(
  id: string,
  userId: string,
  igdbGameId: number,
  platform: string,
  extra: Record<string, unknown> = {},
  at = TEL_AVIV,
) {
  await db.doc(`listings/${id}`).set({
    userId,
    igdbGameId,
    platform,
    gameTitle: `Game ${igdbGameId}`,
    condition: 'good',
    hasCase: true,
    notes: '',
    isForTrade: true,
    isForSale: false,
    photoPaths: [],
    hasPhotos: false,
    status: 'active',
    location: { ...at, geohash: 'sv8wr', areaName: 'Area' },
    createdAt: now,
    updatedAt: now,
    ...extra,
  });
}
const want = (uid: string, igdbGameId: number, platform: string) =>
  db.doc(`wantlist/${uid}/items/${igdbGameId}_${platform}`).set({
    igdbGameId,
    platform,
    gameTitle: `Game ${igdbGameId}`,
    createdAt: now,
  });
const own = (uid: string, igdbGameId: number, platform: string) =>
  db.doc(`library/${uid}/games/${igdbGameId}_${platform}`).set({
    igdbGameId,
    platform,
    gameTitle: `Game ${igdbGameId}`,
    createdAt: now,
  });
const home = (uid: string, at = TEL_AVIV) =>
  db.doc(`users/${uid}/locations/home`).set({ label: 'Home', address: 'Secret 1', ...at });

const cards = async (platforms: string[], rest: Record<string, unknown> = { near: NEAR }) =>
  (await handleQuickMatchGames(user('me'), { platforms, ...rest }, { db, maxAgeMs: 0 })).cards;

async function clear() {
  for (const name of [
    'listings',
    'wantlist',
    'library',
    'users',
    'quickMatch',
    'games',
    'system',
  ]) {
    await db.recursiveDelete(db.collection(name));
  }
}
beforeEach(clear);
afterAll(clear);

describe('quickMatchGames', () => {
  it('says why each game is there, with real counts of people nearby', async () => {
    await game(1, 'Offered', ['ps5']);
    await game(2, 'Wanted', ['ps5']);
    await game(3, 'Alike', ['ps5']);
    await game(4, 'Known', ['ps5']);
    await game(5, 'Mine', ['ps5'], [3]);
    await offer('a1', 'a', 1, 'ps5');
    await offer('a2', 'a', 1, 'ps5');
    await offer('b1', 'b', 1, 'ps5');
    await offer('far', 'c', 1, 'ps5', {}, HAIFA);
    await want('a', 2, 'ps5');
    await want('me', 5, 'ps5');
    await db.doc('system/wellKnownGames').set({ ids: { ps5: [5, 4], switch: [9] } });
    expect(await cards(['ps5'])).toEqual([
      expect.objectContaining({
        igdbGameId: 1,
        offered: 2,
        wanted: 0,
        reason: { kind: 'offered' },
      }),
      expect.objectContaining({ igdbGameId: 2, offered: 0, wanted: 1, reason: { kind: 'wanted' } }),
      expect.objectContaining({ igdbGameId: 3, reason: { kind: 'like', title: 'Mine' } }),
      expect.objectContaining({ igdbGameId: 4, platform: 'ps5', reason: { kind: 'known' } }),
    ]);
    // Without a place, nothing is "near you".
    expect((await cards(['ps5'], {})).map((c) => c.igdbGameId)).toEqual([3, 4]);
  });

  it('never repeats a game that was answered, is owned or listed, or comes from someone blocked', async () => {
    for (const id of [1, 2, 3, 4, 5, 6]) await game(id, `G${id}`, ['ps5']);
    for (const id of [1, 2, 3, 4]) await offer(`a${id}`, 'a', id, 'ps5');
    await offer('b5', 'blocked', 5, 'ps5');
    await offer('m6', 'me', 6, 'ps5');
    await want('a', 6, 'ps5');
    await home('a');
    await want('me', 1, 'ps5');
    await own('me', 2, 'ps5');
    await db.doc('quickMatch/me').set({ hidden: [3], platforms: ['ps5'] });
    await db.doc('users/me/private/settings').set({ blockedUserIds: ['blocked'] });
    expect(await cards(['ps5'], { near: NEAR, answered: [4] })).toEqual([]);
  });

  it('shows one edition of a game, and none when another edition was answered', async () => {
    await game(1, 'Skyrim', ['ps5']);
    await game(2, 'Skyrim: Special Edition', ['ps5']);
    await game(3, 'Tsushima', ['ps5']);
    await game(4, "Tsushima: Director's Cut", ['ps5']);
    await game(5, 'Returnal', ['ps5']);
    await db.doc('system/wellKnownGames').set({ ids: { ps5: [1, 2, 4, 5] } });
    await db.doc('quickMatch/me').set({ hidden: [3], platforms: ['ps5'] });
    const titles = (await cards(['ps5'])).map((c) => c.title.split(':')[0]).sort();
    expect(titles).toEqual(['Returnal', 'Skyrim']);
  });

  it('keeps more of the same series for the end, and mixes the order', async () => {
    for (let i = 1; i <= 9; i += 1) await game(i, `Other${i}`, ['ps5']);
    for (let i = 21; i <= 24; i += 1) await game(i, `FIFA ${i}`, ['ps5']);
    const ids = [21, 22, 23, 24, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    await db.doc('system/wellKnownGames').set({ ids: { ps5: ids } });
    const orders = new Set<string>();
    for (let i = 0; i < 4; i += 1) {
      const round = (await cards(['ps5'])).map((c) => c.title);
      expect(round).toHaveLength(10);
      expect(round.filter((title) => title.startsWith('FIFA'))).toHaveLength(1);
      orders.add(round.join());
    }
    expect(orders.size).toBeGreaterThan(1);
  });

  it('asks only about the user’s consoles, older copies included when they play there', async () => {
    await game(1, 'Both', ['ps4', 'ps5']);
    await game(2, 'Old only', ['ps4']);
    await game(3, 'New only', ['ps5']);
    await game(4, 'Elsewhere', ['switch']);
    await offer('a1', 'a', 1, 'ps4');
    await offer('a2', 'a', 2, 'ps4');
    await offer('a3', 'a', 3, 'ps5');
    await offer('a4', 'a', 4, 'switch');
    const on = async (platforms: string[]) =>
      (await cards(platforms)).map((c) => `${c.igdbGameId}:${c.platform}`).sort();
    expect(await on(['ps5'])).toEqual(['1:ps5', '2:ps4', '3:ps5']);
    expect(await on(['ps4'])).toEqual(['1:ps4', '2:ps4']);
  });

  it('needs sign-in and a console', async () => {
    await expect(handleQuickMatchGames(undefined, {}, { db })).rejects.toMatchObject({
      code: 'unauthenticated',
    });
    await expect(
      handleQuickMatchGames(user('me'), { platforms: [] }, { db }),
    ).rejects.toMatchObject({ code: 'invalid-argument' });
  });
});

describe('quickMatchSwaps', () => {
  const swaps = async (near: unknown = NEAR) =>
    (await handleQuickMatchSwaps(user('me'), { near }, { db })).swaps;

  it('finds someone who offers what I want and wants what I have, also for a PS5 with a PS4 disc', async () => {
    await want('me', 1, 'ps5');
    await own('me', 2, 'ps4');
    await offer('a1', 'a', 1, 'ps4');
    await want('a', 2, 'ps5');
    expect(await swaps()).toEqual([
      { listingId: 'a1', mine: { igdbGameId: 2, platform: 'ps4', gameTitle: 'Game 2' } },
    ]);
  });

  it('leaves out one-sided, sale-only, far and blocked ones', async () => {
    await want('me', 1, 'ps5');
    await own('me', 2, 'ps5');
    await offer('oneSided', 'a', 1, 'ps5');
    for (const uid of ['b', 'c', 'd']) await want(uid, 2, 'ps5');
    await offer('sale', 'b', 1, 'ps5', {
      isForTrade: false,
      isForSale: true,
      askingPriceAgorot: 5000,
    });
    await offer('far', 'c', 1, 'ps5', {}, HAIFA);
    await offer('blocked', 'd', 1, 'ps5');
    await db.doc('users/me/private/settings').set({ blockedByUserIds: ['d'] });
    expect(await swaps()).toEqual([]);
  });
});

describe('saveWellKnownGames', () => {
  it('keeps the best known games of each console', async () => {
    const query = jest.fn(async (_endpoint: string, body: string) =>
      body.includes('platforms = (167)') ? [{ id: 7 }, { id: 3 }, { nope: 1 }] : [],
    );
    await expect(saveWellKnownGames({ query }, db)).resolves.toBe(2);
    expect((await db.doc('system/wellKnownGames').get()).get('ids')).toMatchObject({
      ps5: [7, 3],
      switch: [],
    });
  });
});
