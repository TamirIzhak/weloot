import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

import { leaveLibrary } from './leaveLibrary';

const db = getFirestore(getApps()[0] ?? initializeApp());
const game = db.doc('library/u1/games/7_ps5');
const at = (ms: number) => Timestamp.fromMillis(ms);
const listing = (status: string) => ({
  userId: 'u1',
  igdbGameId: 7,
  platform: 'ps5' as const,
  status,
  updatedAt: at(2000),
});
const has = async () => (await game.get()).exists;

beforeEach(() => game.set({ igdbGameId: 7, platform: 'ps5', createdAt: at(1000) }));
afterAll(() => db.recursiveDelete(db.collection('library')));

describe('leaveLibrary', () => {
  it.each(['traded', 'sold'])('takes a %s game out, again without harm', async (status) => {
    await leaveLibrary(db, listing('reserved'), listing(status));
    expect(await has()).toBe(false);
    await leaveLibrary(db, listing('reserved'), listing(status));
    expect(await has()).toBe(false);
  });

  it.each(['active', 'paused', 'reserved', 'removed'])('keeps a %s one', async (status) => {
    await leaveLibrary(db, listing('draft'), listing(status));
    expect(await has()).toBe(true);
  });

  it('keeps a copy added later, one on another console, and other changes to a closed listing', async () => {
    await leaveLibrary(db, listing('sold'), listing('sold'));
    await leaveLibrary(db, listing('active'), { ...listing('sold'), platform: 'ps4' });
    await leaveLibrary(db, listing('active'), undefined);
    await game.update({ createdAt: at(3000) });
    await leaveLibrary(db, listing('active'), listing('sold'));
    expect(await has()).toBe(true);
  });
});
