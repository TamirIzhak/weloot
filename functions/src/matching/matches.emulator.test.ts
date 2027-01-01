import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

import type { Push } from '../notifications/notifications';
import { noteListing } from './lists';
import { matchOnListingWrite, matchOnWantWrite, recomputePair, type NewPerfect } from './matches';
import { notifyPerfectMatch } from './perfectPush';

jest.mock('firebase-functions/v2/https', () => jest.requireActual('../testing/https'));
jest.mock('firebase-functions', () => ({ logger: { warn: jest.fn() } }));

const db = getFirestore(getApps()[0] ?? initializeApp());
const now = Timestamp.fromMillis(Date.UTC(2026, 9, 25));

const ELDEN = 119133;
const ZELDA = 119388;
const OTHER = 1942;

function listingData(userId: string, igdbGameId: number, overrides: Record<string, unknown> = {}) {
  return {
    userId,
    igdbGameId,
    platform: igdbGameId === ZELDA ? 'switch' : 'ps5',
    gameTitle: igdbGameId === ZELDA ? 'Zelda' : 'Elden Ring',
    condition: 'good',
    hasCase: true,
    notes: '',
    isForTrade: true,
    isForSale: false,
    photoPaths: [],
    hasPhotos: false,
    status: 'active',
    location: { lat: 32.08, lng: 34.78, geohash: 'sv8wr', areaName: 'Tel Aviv' },
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

/** Writes a listing and runs the trigger the way the function does. */
async function putListing(id: string, data: Record<string, unknown> | null) {
  const ref = db.doc(`listings/${id}`);
  const before = (await ref.get()).data();
  if (data) await ref.set(data);
  else await ref.delete();
  return matchOnListingWrite(db, id, before, data ?? undefined);
}

async function putWant(
  uid: string,
  igdbGameId: number,
  platform?: string,
  remove = false,
  onPerfect?: (fresh: NewPerfect) => Promise<unknown>,
) {
  const ref = db.doc(`wantlist/${uid}/items/${igdbGameId}_${platform ?? 'any'}`);
  const before = (await ref.get()).data();
  const after = remove
    ? undefined
    : { igdbGameId, gameTitle: 'Game', createdAt: now, ...(platform ? { platform } : {}) };
  if (after) await ref.set(after);
  else await ref.delete();
  return matchOnWantWrite(db, uid, ref.id, before, after, onPerfect);
}

const match = async (uid: string, other: string) =>
  (await db.doc(`matches/${uid}/items/${other}`).get()).data();

async function clear() {
  for (const name of [
    'listings',
    'wantlist',
    'matches',
    'matchLists',
    'alerts',
    'alertState',
    'users',
  ]) {
    await db.recursiveDelete(db.collection(name));
  }
}

beforeEach(clear);
afterAll(clear);

describe('matching', () => {
  it('creates a one-way match when someone lists a game you want, and removes it when paused', async () => {
    await putWant('alice', ELDEN, 'ps5');
    await expect(putListing('b1', listingData('bob', ELDEN))).resolves.toBe(1);
    expect(await match('alice', 'bob')).toMatchObject({
      theirListingIds: ['b1'],
      myListingIds: [],
      perfect: false,
    });
    // Bob wants nothing of hers, but something else she has may do for his game.
    expect(await match('bob', 'alice')).toMatchObject({
      theirListingIds: [],
      myListingIds: ['b1'],
      perfect: false,
      swap: true,
    });

    await putListing('b1', listingData('bob', ELDEN, { status: 'paused' }));
    expect(await match('alice', 'bob')).toBeUndefined();
    expect(await match('bob', 'alice')).toBeUndefined();
  });

  it('becomes perfect for both when the other side wants what you have, and back when that goes', async () => {
    await putListing('a1', listingData('alice', ZELDA));
    await putListing('b1', listingData('bob', ELDEN));
    await putWant('alice', ELDEN);
    expect(await match('alice', 'bob')).toMatchObject({ perfect: false });

    await putWant('bob', ZELDA, 'switch');
    expect(await match('alice', 'bob')).toMatchObject({
      perfect: true,
      theirListingIds: ['b1'],
      myListingIds: ['a1'],
      distanceKm: 0,
    });
    expect(await match('bob', 'alice')).toMatchObject({ perfect: true, theirListingIds: ['a1'] });

    // Alice's Zelda is reserved in a deal: Bob loses his match, Alice keeps a one-way one.
    await putListing('a1', listingData('alice', ZELDA, { status: 'reserved' }));
    expect(await match('bob', 'alice')).toMatchObject({ swap: true, theirListingIds: [] });
    expect(await match('alice', 'bob')).toMatchObject({
      perfect: false,
      swap: false,
      myListingIds: [],
    });

    // Alice removes Elden Ring from her want list: no match left.
    await putWant('alice', ELDEN, undefined, true);
    expect(await match('alice', 'bob')).toBeUndefined();
  });

  it('only recomputes the pairs a change can affect', async () => {
    await putWant('alice', ELDEN);
    await putWant('carol', ZELDA);
    // Bob's Elden Ring concerns Alice only, not Carol.
    await expect(putListing('b1', listingData('bob', ELDEN))).resolves.toBe(1);
    // A change matching doesn't see costs nothing.
    await expect(putListing('b1', listingData('bob', ELDEN, { notes: 'mint' }))).resolves.toBe(0);
    expect(await match('carol', 'bob')).toBeUndefined();
  });

  it('recomputes nothing when only an offer is marked (#260)', async () => {
    await putListing('b1', listingData('bob', ELDEN));
    const want = { igdbGameId: ELDEN, platform: 'ps5', gameTitle: 'Game', createdAt: now };
    expect(await matchOnWantWrite(db, 'alice', `${ELDEN}_ps5`, undefined, want)).toBe(1);
    expect(
      await matchOnWantWrite(db, 'alice', `${ELDEN}_ps5`, want, { ...want, listingIds: ['b1'] }),
    ).toBe(0);
  });

  it('respects the console on the want list', async () => {
    await putWant('alice', ELDEN, 'ps4');
    await putListing('b1', listingData('bob', ELDEN));
    expect(await match('alice', 'bob')).toBeUndefined();
  });

  it('takes an older console’s copy that plays on the wanted one', async () => {
    await putWant('alice', ELDEN, 'ps5');
    await putListing('b1', listingData('bob', ELDEN, { platform: 'ps4' }));
    expect(await match('alice', 'bob')).toMatchObject({ theirListingIds: ['b1'] });
  });

  it('ignores alerts that share the `items` name', async () => {
    await db.doc('alerts/dave/items/x').set({ igdbGameId: ELDEN, radiusKm: 25, source: 'search' });
    await expect(putListing('b1', listingData('bob', ELDEN))).resolves.toBe(0);
    expect(await match('dave', 'bob')).toBeUndefined();
  });

  it('never matches users who blocked each other', async () => {
    await db.doc('users/alice/private/settings').set({ blockedUserIds: ['bob'] });
    await putWant('alice', ELDEN);
    await putListing('b1', listingData('bob', ELDEN));
    expect(await match('alice', 'bob')).toBeUndefined();
  });

  it('gives the same result however often or in whatever order it runs', async () => {
    await putWant('alice', ELDEN);
    await db.doc('listings/b1').set(listingData('bob', ELDEN));
    // Either order (run one after the other: parallel transactions on one pair only add lock retries).
    await recomputePair(db, 'bob', 'alice');
    await recomputePair(db, 'alice', 'bob');
    const first = await match('alice', 'bob');
    await recomputePair(db, 'alice', 'bob');
    // Nothing changed, so nothing was rewritten (same updatedAt).
    expect(await match('alice', 'bob')).toEqual(first);
    expect(first).toMatchObject({ theirListingIds: ['b1'] });
  });

  it('takes the sign off a game that is off Wanted, and keeps it on the owner’s other one', async () => {
    await putListing('a1', listingData('alice', ZELDA));
    await putWant('bob', ZELDA);
    await putListing('b1', listingData('bob', ELDEN));
    await putListing('b2', listingData('bob', OTHER));
    await putWant('alice', ELDEN);
    await putWant('alice', OTHER);
    expect(await match('alice', 'bob')).toMatchObject({ theirListingIds: ['b1', 'b2'] });

    await putWant('alice', ELDEN, undefined, true);
    expect(await match('alice', 'bob')).toMatchObject({ perfect: true, theirListingIds: ['b2'] });
  });

  it('tries again when the database fails, and one failure does not stop the others', async () => {
    const others = ['u1', 'u2', 'u3'];
    for (const other of others) await db.doc(`listings/${other}`).set(listingData(other, ELDEN));
    const real = db.runTransaction.bind(db);
    const run = jest.spyOn(db, 'runTransaction');
    run.mockRejectedValueOnce(new Error('ABORTED'));
    await putWant('alice', ELDEN);
    for (const other of others) expect(await match('alice', other)).toBeDefined();

    // One pair that never works: the others are still done, and it's reported.
    let bad = 0;
    run.mockImplementation((update, options) =>
      real(async (tx) => {
        const remove = tx.delete.bind(tx);
        tx.delete = (ref) => {
          if (ref.path !== 'matches/alice/items/u2') return remove(ref);
          bad++;
          throw new Error('broken');
        };
        return update(tx);
      }, options),
    );
    await expect(putWant('alice', ELDEN, undefined, true)).rejects.toThrow('1 of 3 matches failed');
    run.mockRestore();
    expect(bad).toBe(3);
    expect(await match('alice', 'u1')).toBeUndefined();
    expect(await match('alice', 'u3')).toBeUndefined();
  }, 30_000);

  it('reads one document for a big collection, and keeps it right (#315)', async () => {
    await putWant('alice', ELDEN);
    const batch = db.batch();
    for (let i = 0; i < 300; i++)
      batch.set(db.doc(`listings/old${i}`), listingData('bob', 9000 + i));
    await batch.commit();
    await putListing('b1', listingData('bob', ELDEN));
    const lists = async () => (await db.doc('matchLists/bob').get()).get('listings') as object;
    expect(Object.keys(await lists())).toHaveLength(301);

    // Without its listings' own documents, it still knows them: it didn't read them again.
    await db.recursiveDelete(db.collection('listings'));
    await recomputePair(db, 'alice', 'bob');
    expect(await match('alice', 'bob')).toMatchObject({ theirListingIds: ['b1'] });

    // Events late, twice and out of order copy what's there now.
    await noteListing(db, 'bob', 'b1');
    await Promise.all([1, 2, 3, 4, 5].map((i) => noteListing(db, 'bob', `old${i}`)));
    expect(Object.keys(await lists())).toHaveLength(295);
    await recomputePair(db, 'alice', 'bob');
    expect(await match('alice', 'bob')).toBeUndefined();
  });

  it('removes matches when the listing is deleted', async () => {
    await putWant('alice', ELDEN);
    await putListing('b1', listingData('bob', ELDEN));
    await putListing('b1', null);
    expect(await match('alice', 'bob')).toBeUndefined();
  });
});

describe('perfect match pushes', () => {
  const sent: { tokens: string[]; push: Push }[] = [];
  const sender = {
    send: async (tokens: string[], push: Push) => {
      sent.push({ tokens, push });
      return { invalidTokens: [] };
    },
  };
  const wantAndNotify = (uid: string, game: number, remove = false) =>
    putWant(uid, game, undefined, remove, (fresh) => notifyPerfectMatch(db, sender, fresh));

  /** Bob has Elden Ring and wants Zelda; Alice has Zelda. One want from Alice makes it perfect. */
  async function almostPerfect(bobSettings: Record<string, unknown> = {}) {
    sent.length = 0;
    await db.doc('users/alice').set({ username: 'alice' });
    await db
      .doc('users/bob/private/settings')
      .set({ fcmTokens: ['bob-phone'], preferredLanguage: 'en', ...bobSettings });
    await putListing('b1', listingData('bob', ELDEN));
    await putListing('a1', listingData('alice', ZELDA));
    await putWant('bob', ZELDA);
  }

  it('tells the other side once, naming both games', async () => {
    await almostPerfect();
    await wantAndNotify('alice', ELDEN);
    expect(sent).toEqual([
      {
        tokens: ['bob-phone'],
        push: {
          title: 'A perfect match on WeLoot',
          body: 'alice wants your Elden Ring and has Zelda',
          data: { type: 'listing', listingId: 'a1', source: 'match' },
        },
      },
    ]);
    // Off the list and on again within 6 hours: still one push.
    await wantAndNotify('alice', ELDEN, true);
    await wantAndNotify('alice', ELDEN);
    expect(sent).toHaveLength(1);
  });

  it('stays quiet with alerts off, too far away, or for a game that is for sale only', async () => {
    await almostPerfect({ notificationPrefs: { alerts: false } });
    await wantAndNotify('alice', ELDEN);
    expect(sent).toHaveLength(0);

    await clear();
    await almostPerfect();
    const haifa = { lat: 32.79, lng: 34.99, geohash: 'sv8zz', areaName: 'Haifa' };
    await putListing('a1', listingData('alice', ZELDA, { location: haifa }));
    await wantAndNotify('alice', ELDEN);
    expect(sent).toHaveLength(0);

    await clear();
    await almostPerfect();
    await putListing(
      'a1',
      listingData('alice', ZELDA, { isForTrade: false, isForSale: true, askingPriceAgorot: 5000 }),
    );
    await wantAndNotify('alice', ELDEN);
    expect(sent).toHaveLength(0);
    expect(await match('bob', 'alice')).toMatchObject({ perfect: false });
  });
});
