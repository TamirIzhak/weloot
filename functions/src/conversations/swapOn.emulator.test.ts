import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

import type { Push } from '../notifications/notifications';
import { runSwapOn } from './swapOn';

jest.mock('firebase-functions', () => ({ logger: { warn: jest.fn() } }));
jest.mock('firebase-functions/v2/https', () => jest.requireActual('../testing/https'));

const db = getFirestore(getApps()[0] ?? initializeApp());
// 19:00 in Israel (winter time).
const NOW = new Date('2027-01-20T17:00:00Z');
const DAY = 24 * 3_600_000;
const days = (n: number, from = NOW) => new Date(from.getTime() + n * DAY);
const sent: { tokens: string[]; push: Push }[] = [];
const deps = {
  db,
  sender: {
    send: async (tokens: string[], push: Push) => {
      sent.push({ tokens, push });
      return { invalidTokens: [] };
    },
  },
};

async function clear() {
  for (const name of ['conversations', 'listings', 'users', 'library'])
    await db.recursiveDelete(db.collection(name));
}
const swap = (completedAt: Date, status = 'completed') =>
  db.doc('conversations/c1/offers/o1').set({
    fromUid: 'dana',
    toUid: 'bob',
    deal: { status, completedAt: Timestamp.fromDate(completedAt) },
  });
const got = (uid: string, igdbGameId: number, gameTitle: string, fromDeal = 'o1') =>
  db
    .doc(`library/${uid}/games/${igdbGameId}_ps5`)
    .set({ igdbGameId, platform: 'ps5', gameTitle, fromDeal, createdAt: Timestamp.now() });
const person = (uid: string, settings: object) =>
  db.doc(`users/${uid}/private/settings`).set({ fcmTokens: [`t-${uid}`], ...settings });

beforeEach(async () => {
  await clear();
  sent.length = 0;
  await person('dana', { preferredLanguage: 'he' });
  await person('bob', { preferredLanguage: 'en' });
  await got('dana', 1, 'Elden Ring');
  await got('bob', 2, 'Hades');
});
afterAll(clear);

describe('"Finished it? Swap it on"', () => {
  it('asks each side once, three weeks after, about what they got', async () => {
    await swap(days(-21));
    await expect(runSwapOn(deps, NOW)).resolves.toBe(2);
    expect(sent).toEqual([
      {
        tokens: ['t-dana'],
        push: {
          title: 'סיימתם את Elden Ring?',
          body: 'תחליפו הלאה',
          data: { type: 'library', game: '1_ps5' },
        },
      },
      {
        tokens: ['t-bob'],
        push: {
          title: 'Finished Hades?',
          body: 'Swap it on',
          data: { type: 'library', game: '2_ps5' },
        },
      },
    ]);
    await expect(runSwapOn(deps, days(1))).resolves.toBe(0);
    expect(sent).toHaveLength(2);
  });

  it('waits for three weeks and for the evening, and leaves old or unfinished swaps alone', async () => {
    await swap(days(-20));
    await expect(runSwapOn(deps, NOW)).resolves.toBe(0);
    await swap(days(-30));
    await expect(runSwapOn(deps, NOW)).resolves.toBe(0);
    await swap(days(-22), 'disputed');
    await expect(runSwapOn(deps, NOW)).resolves.toBe(0);
    await swap(days(-22));
    for (const at of ['2027-01-20T07:00:00Z', '2027-01-20T18:30:00Z', '2027-01-20T23:00:00Z'])
      await expect(runSwapOn(deps, new Date(at))).resolves.toBe(0);
    await expect(runSwapOn(deps, NOW)).resolves.toBe(2);
  });

  it('skips a game that is listed, gone or from elsewhere, and who switched it off', async () => {
    await swap(days(-21));
    await db
      .doc('listings/l1')
      .set({ userId: 'dana', igdbGameId: 1, platform: 'ps5', status: 'active' });
    await person('bob', { notificationPrefs: { deals: false } });
    await expect(runSwapOn(deps, NOW)).resolves.toBe(0);

    await db.recursiveDelete(db.collection('library'));
    await got('dana', 3, 'Astro Bot', 'another');
    await swap(days(-21));
    await expect(runSwapOn(deps, NOW)).resolves.toBe(0);
  });

  it('asks about a game whose earlier listing is closed', async () => {
    await swap(days(-21));
    await db
      .doc('listings/l1')
      .set({ userId: 'dana', igdbGameId: 1, platform: 'ps5', status: 'traded' });
    await expect(runSwapOn(deps, NOW)).resolves.toBe(2);
  });
});
