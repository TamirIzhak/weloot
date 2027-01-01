import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp, type DocumentReference } from 'firebase-admin/firestore';

import type { PlatformKey } from '@weloot/shared';

import { handleSetBlocked } from '../safety/block';
import { checkMatches, repairMatches } from './checkMatches';
import { matchOnListingWrite, matchOnWantWrite } from './matches';

jest.mock('firebase-functions/v2/https', () => jest.requireActual('../testing/https'));
jest.mock('firebase-functions', () => ({ logger: { warn: jest.fn(), error: jest.fn() } }));

// Many changes at once, with their events late, out of order and twice, as Firestore may deliver them. Whatever
// happens on the way, the stored matches must end up as the rules say. The rules are written here a second time, on
// purpose the plain way, so a mistake in the engine isn't repeated in what it's checked against.

const db = getFirestore(getApps()[0] ?? initializeApp());
const now = Timestamp.fromMillis(Date.UTC(2026, 11, 25));

const USERS = ['ann', 'ben', 'cat', 'dan', 'eve'];
const GAMES = [101, 102, 103];
const CONSOLES = ['ps4', 'ps5', 'switch', 'xbox_series'] as const;
const STATUSES = ['active', 'active', 'active', 'paused', 'reserved', 'sold'];
const PLACES = [
  { lat: 32.08, lng: 34.78, geohash: 'sv8wr', areaName: 'Tel Aviv' },
  { lat: 32.79, lng: 34.99, geohash: 'sv8zz', areaName: 'Haifa' },
];

/** The same numbers for the same seed, so a failure can be run again. */
function randomFrom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

type Row = Record<string, unknown>;

async function clear() {
  for (const name of ['listings', 'wantlist', 'matches', 'matchLists', 'users', 'newForYou'])
    await db.recursiveDelete(db.collection(name));
}

/** What every user should see about every other one, straight from the data. */
async function expected() {
  const listings = (await db.collection('listings').get()).docs.map((d) => ({
    ...(d.data() as Row),
    id: d.id,
  })) as (Row & { id: string })[];
  const out: Record<string, { ids: string[]; mine: string[]; perfect: boolean }> = {};
  const wants: Record<string, Row[]> = {};
  const blocks: Record<string, string[]> = {};
  for (const user of USERS) {
    wants[user] = (await db.collection(`wantlist/${user}/items`).get()).docs.map((d) => d.data());
    blocks[user] =
      (await db.doc(`users/${user}/private/settings`).get()).get('blockedUserIds') ?? [];
  }
  const has = (owner: string, wanter: string) =>
    listings.filter(
      (l) =>
        l.userId === owner &&
        l.status === 'active' &&
        wants[wanter]?.some(
          (w) =>
            w.igdbGameId === l.igdbGameId &&
            (w.platform === undefined ||
              w.platform === l.platform ||
              (w.platform === 'ps5' && l.platform === 'ps4')),
        ),
    );
  for (const me of USERS)
    for (const other of USERS) {
      if (me === other || blocks[me]?.includes(other) || blocks[other]?.includes(me)) continue;
      const theirs = has(other, me);
      const mine = has(me, other).filter((l) => l.isForTrade === true);
      if (theirs.length + mine.length === 0) continue;
      out[`${me}/${other}`] = {
        ids: theirs.map((l) => l.id).sort(),
        mine: mine.map((l) => l.id).sort(),
        perfect: mine.length > 0 && theirs.some((l) => l.isForTrade === true),
      };
    }
  return out;
}

async function stored() {
  const out: Record<string, { ids: string[]; mine: string[]; perfect: boolean }> = {};
  for (const me of USERS)
    for (const d of (await db.collection(`matches/${me}/items`).get()).docs)
      out[`${me}/${d.id}`] = {
        ids: [...(d.get('theirListingIds') as string[])].sort(),
        mine: [...(d.get('myListingIds') as string[])].sort(),
        perfect: d.get('perfect') as boolean,
      };
  return out;
}

async function storm(seed: number, changes: number) {
  const random = randomFrom(seed);
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)] as T;
  const events: (() => Promise<unknown>)[] = [];
  const running: Promise<unknown>[] = [];
  const write = async (ref: DocumentReference, after: Row | null) => {
    const before = (await ref.get()).data();
    if (after) await ref.set(after);
    else await ref.delete();
    return before;
  };

  for (let i = 0; i < changes; i++) {
    const user = pick(USERS);
    const game = pick(GAMES);
    const kind = random();
    if (kind < 0.45) {
      const platform = pick<PlatformKey | undefined>([undefined, ...CONSOLES]);
      const after =
        random() < 0.55
          ? { igdbGameId: game, gameTitle: 'Game', createdAt: now, ...(platform && { platform }) }
          : null;
      const ref = db.doc(`wantlist/${user}/items/${game}_${platform ?? 'any'}`);
      const before = await write(ref, after);
      events.push(() => matchOnWantWrite(db, user, ref.id, before, after ?? undefined));
    } else if (kind < 0.93) {
      const ref = db.doc(`listings/${user}-${Math.floor(random() * 3)}`);
      const forTrade = random() < 0.7;
      const after =
        random() < 0.85
          ? {
              userId: user,
              igdbGameId: game,
              platform: pick(CONSOLES),
              gameTitle: 'Game',
              condition: 'good',
              hasCase: true,
              notes: '',
              isForTrade: forTrade,
              isForSale: !forTrade,
              ...(forTrade ? {} : { askingPriceAgorot: 5000 }),
              photoPaths: [],
              hasPhotos: false,
              status: pick(STATUSES),
              location: pick(PLACES),
              createdAt: now,
              updatedAt: now,
            }
          : null;
      const before = await write(ref, after);
      events.push(() => matchOnListingWrite(db, ref.id, before, after ?? undefined));
    } else {
      const other = pick(USERS.filter((u) => u !== user));
      running.push(
        handleSetBlocked(
          { uid: user } as never,
          { userId: other, blocked: random() < 0.5 },
          { db },
        ),
      );
    }
    // Late and out of order; some twice.
    while (events.length > 4) {
      const [event] = events.splice(Math.floor(random() * events.length), 1);
      if (!event) break;
      running.push(event());
      if (random() < 0.15) running.push(event());
    }
  }
  running.push(...events.map((event) => event()));
  const results = await Promise.allSettled(running);
  return results.flatMap((r) => (r.status === 'rejected' ? [String(r.reason)] : []));
}

beforeEach(async () => {
  await clear();
  for (const user of USERS) {
    await db.doc(`users/${user}`).set({ username: user });
    await db.doc(`users/${user}/private/settings`).set({ blockedUserIds: [] });
  }
});
afterAll(clear);

describe('matches after many changes at once', () => {
  it.each([1, 2, 3, 4])(
    'end up as the rules say (run %i)',
    async (seed) => {
      const failures = await storm(seed, 25);
      expect(failures).toEqual([]);
      expect(await stored()).toEqual(await expected());
      expect((await checkMatches(db)).counts).toMatchObject({
        unreadable: 0,
        missing: 0,
        different: 0,
        leftOver: 0,
        signsWithoutWish: 0,
      });
    },
    60_000,
  );

  it('are reported and repaired by the check when they are wrong', async () => {
    const match = { theirListingIds: ['gone'], myListingIds: ['gone2'], perfect: true, score: 1 };
    await db.doc('matches/ann/items/ben').set({ ...match, updatedAt: now });
    await db.doc('newForYou/ann/items/gone').set({ alertKey: 'w_101_any' });
    const { counts, wrong } = await checkMatches(db);
    expect(counts).toMatchObject({ leftOver: 1, signsWithoutWish: 1, found: 0 });
    await repairMatches(db, wrong);
    expect((await checkMatches(db)).wrong).toEqual([]);
  });
});
