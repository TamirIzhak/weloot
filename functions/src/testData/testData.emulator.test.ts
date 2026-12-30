import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

import { listingSchema, userProfileSchema, wantlistItemSchema } from '@weloot/shared';

import { addTestData, clearTestData } from './testData';

jest.mock('firebase-functions/v2/https', () => jest.requireActual('../testing/https'));

const db = getFirestore(getApps()[0] ?? initializeApp());
const NAMES = ['listings', 'games', 'users', 'usernames', 'wantlist'];
const TITLES = [
  'Elden Ring',
  'God of War Ragnarök',
  'Hogwarts Legacy',
  'Bloodborne',
  'Ghost of Tsushima',
  'Mario Kart 8 Deluxe',
  'Super Mario Odyssey',
  'Halo Infinite',
  'Starfield',
  'Gears 5',
];

async function clear() {
  for (const name of NAMES) await db.recursiveDelete(db.collection(name));
}
beforeEach(async () => {
  await clear();
  for (const [i, title] of TITLES.entries()) {
    await db.doc(`games/${i + 1}`).set({
      title,
      slug: `game-${i}`,
      platforms: ['ps4', 'ps5', 'switch', 'xbox_one', 'xbox_series'],
      platformIds: [],
      genres: [],
      altNames: [],
      similarGameIds: [],
      igdbUpdatedAt: 1700000000,
    });
  }
});
afterAll(clear);

it('adds valid, labelled test people and listings, once, and removes only those', async () => {
  await db.doc('users/me').set({ username: 'Me' });
  await db.doc('listings/mine').set({ userId: 'me' });

  const added = await addTestData(db);
  expect(added).toMatchObject({ people: 12, listings: 48, wants: 60 });
  await addTestData(db);

  const listings = (await db.collection('listings').get()).docs.filter((d) => d.id !== 'mine');
  expect(listings).toHaveLength(48);
  for (const d of listings) {
    expect(listingSchema.parse(d.data())).toMatchObject({
      status: 'active',
      notes: 'Test listing',
    });
  }
  const users = (await db.collection('users').get()).docs.filter((d) => d.id !== 'me');
  expect(users).toHaveLength(12);
  for (const d of users) expect(userProfileSchema.parse(d.data()).username).toMatch(/^Test_/);
  const wants = await db.collectionGroup('items').get();
  expect(wants.size).toBe(60);
  for (const d of wants.docs) wantlistItemSchema.parse(d.data());

  expect(await clearTestData(db)).toEqual({ people: 12, listings: 48 });
  expect((await db.collection('listings').get()).docs.map((d) => d.id)).toEqual(['mine']);
  expect((await db.collection('users').get()).docs.map((d) => d.id)).toEqual(['me']);
  expect((await db.collection('usernames').get()).size).toBe(0);
  expect((await db.collectionGroup('items').get()).size).toBe(0);
  expect((await db.collectionGroup('locations').get()).size).toBe(0);
});

it('says so when the game list is not loaded', async () => {
  await db.recursiveDelete(db.collection('games'));
  await expect(addTestData(db)).rejects.toThrow('load it first');
});
