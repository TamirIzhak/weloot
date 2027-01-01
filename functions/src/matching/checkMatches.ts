import type { Firestore } from 'firebase-admin/firestore';

import {
  computeMatch,
  listingSchema,
  wantlistItemSchema,
  wantsListing,
  type MatchListing,
  type MatchResult,
  type MatchWant,
} from '@weloot/shared';

import { forgetLists } from './lists';
import { recomputePair } from './matches';

// Checks the stored matches against the data they come from (the `check-matches` job, dev project only). Reads
// everything, so it's for a small project. The output is public: counts only, never who or which game.

const listOf = (value: unknown) => (Array.isArray(value) ? (value as string[]) : []);
const sorted = (ids: readonly string[]) => [...ids].sort().join();
/** What the app shows of a match; order and score aside. */
const sign = (m: Pick<MatchResult, 'theirListingIds' | 'myListingIds' | 'perfect' | 'swap'>) =>
  `${sorted(m.theirListingIds)}|${sorted(m.myListingIds)}|${m.perfect}|${m.swap}`;

export async function checkMatches(db: Firestore) {
  const [items, listingDocs, settings, newForYou] = await Promise.all([
    db.collectionGroup('items').get(),
    db.collection('listings').get(),
    db.collectionGroup('private').get(),
    db.collection('newForYou').listDocuments(),
  ]);

  const wants = new Map<string, MatchWant[]>();
  const wantIds = new Map<string, Set<string>>();
  const stored = new Map<string, MatchResult>();
  /** Pairs (viewer/other) whose stored match isn't what it should be. */
  const wrong: string[] = [];
  let unreadable = 0;
  for (const d of items.docs) {
    const owner = d.ref.parent.parent;
    if (owner?.parent.id === 'wantlist') {
      const parsed = wantlistItemSchema.safeParse(d.data());
      if (!parsed.success) {
        unreadable++;
        continue;
      }
      wants.set(owner.id, [...(wants.get(owner.id) ?? []), parsed.data]);
      wantIds.set(owner.id, (wantIds.get(owner.id) ?? new Set()).add(d.id));
    } else if (owner?.parent.id === 'matches') {
      stored.set(`${owner.id}/${d.id}`, d.data() as MatchResult);
    }
  }
  const listings = new Map<string, MatchListing[]>();
  const open = new Map<string, MatchListing>();
  for (const d of listingDocs.docs) {
    if (d.get('status') !== 'active') continue;
    const parsed = listingSchema.safeParse(d.data());
    if (!parsed.success) {
      unreadable++;
      continue;
    }
    const listing = { ...parsed.data, ...parsed.data.location, id: d.id };
    listings.set(parsed.data.userId, [...(listings.get(parsed.data.userId) ?? []), listing]);
    open.set(d.id, listing);
  }
  const blocked = new Map(
    settings.docs.map((d) => [d.ref.parent.parent?.id ?? '', listOf(d.get('blockedUserIds'))]),
  );

  const people = [...new Set([...wants.keys(), ...listings.keys()])];
  const right = new Map<string, MatchResult>();
  for (const [i, a] of people.entries())
    for (const b of people.slice(i + 1)) {
      if (blocked.get(a)?.includes(b) || blocked.get(b)?.includes(a)) continue;
      const { forA, forB } = computeMatch({
        aWants: wants.get(a) ?? [],
        bWants: wants.get(b) ?? [],
        aListings: listings.get(a) ?? [],
        bListings: listings.get(b) ?? [],
      });
      if (forA) right.set(`${a}/${b}`, forA);
      if (forB) right.set(`${b}/${a}`, forB);
    }

  let missing = 0;
  let different = 0;
  let leftOver = 0;
  for (const [pair, match] of right) {
    const now = stored.get(pair);
    if (!now) missing++;
    else if (sign(now) !== sign(match)) different++;
    else continue;
    wrong.push(pair);
  }
  /** Games with the perfect match sign on them that their viewer doesn't want. */
  let signsWithoutWish = 0;
  for (const [pair, match] of stored) {
    if (!right.has(pair)) {
      leftOver++;
      wrong.push(pair);
    }
    if (!match.perfect) continue;
    const mine = wants.get(pair.split('/')[0] ?? '') ?? [];
    for (const id of match.theirListingIds) {
      const listing = open.get(id);
      if (!listing || !mine.some((want) => wantsListing(want, listing))) signsWithoutWish++;
    }
  }

  /** Of the wrong ones, those with a copy for an older console that plays on the one asked for (a rule of its own). */
  const withOlderConsole = wrong.filter((pair) => {
    const [me = '', other = ''] = pair.split('/');
    const older = (viewer: string, owner: string) =>
      (listings.get(owner) ?? []).some((listing) => {
        const asked = (wants.get(viewer) ?? []).filter((want) => wantsListing(want, listing));
        return (
          asked.length > 0 && asked.every((w) => w.platform && w.platform !== listing.platform)
        );
      });
    return older(me, other) || older(other, me);
  }).length;

  /** Found for a wish that's off Wanted by now, and still shown on Home. */
  let foundForOldWish = 0;
  let found = 0;
  for (const user of newForYou) {
    for (const d of (await user.collection('items').get()).docs) {
      if (!open.has(d.id)) continue;
      found++;
      const key = d.get('alertKey') as unknown;
      if (
        typeof key === 'string' &&
        key.startsWith('w_') &&
        !wantIds.get(user.id)?.has(key.slice(2))
      )
        foundForOldWish++;
    }
  }
  const counts = {
    people: people.length,
    wants: [...wants.values()].flat().length,
    openListings: open.size,
    unreadable,
    matches: right.size,
    perfect: [...right.values()].filter((m) => m.perfect).length,
    missing,
    different,
    leftOver,
    withOlderConsole,
    signsWithoutWish,
    found,
    foundForOldWish,
  };
  return { counts, wrong };
}

/**
 * Computes the wrong matches again, the way the matching functions do, without telling anyone. For matches from before a
 * rule changed: nothing else touches them until one of the two changes something.
 */
export async function repairMatches(db: Firestore, wrong: readonly string[]): Promise<number> {
  const people = new Set(wrong.flatMap((pair) => pair.split('/')));
  for (const uid of people) await forgetLists(db, uid);
  for (const pair of wrong) {
    const [me = '', other = ''] = pair.split('/');
    await recomputePair(db, me, other);
  }
  return wrong.length;
}

const WAIT_MS = 60_000;

/**
 * How long a change on Wanted takes to reach the matches: a test person wants a game only other test people have, then
 * doesn't, a few times. No real person's matches change, and test people have no phone to notify.
 */
export async function timeMatches(db: Firestore, isTest: (uid: string) => boolean, rounds: number) {
  const active = await db.collection('listings').where('status', '==', 'active').get();
  const owners = new Map<number, string[]>();
  const titles = new Map<number, string>();
  for (const d of active.docs) {
    const game = d.get('igdbGameId') as number;
    owners.set(game, [...(owners.get(game) ?? []), d.get('userId') as string]);
    titles.set(game, d.get('gameTitle') as string);
  }
  const people = [...new Set([...owners.values()].flat())].filter(isTest).sort();
  for (const uid of people) {
    const wants = await db.collection(`wantlist/${uid}/items`).get();
    const wanted = new Set(wants.docs.map((d) => d.get('igdbGameId') as number));
    for (const [igdbGameId, all] of owners) {
      const other = all[0];
      if (!other || wanted.has(igdbGameId) || all.includes(uid) || !all.every(isTest)) continue;
      const match = db.doc(`matches/${uid}/items/${other}`);
      // Another wish may match the two already: then there's nothing to see appear.
      if ((await match.get()).exists) continue;
      const want = db.doc(`wantlist/${uid}/items/${igdbGameId}_any`);
      const until = (there: boolean) =>
        new Promise<number>((resolve, reject) => {
          const start = Date.now();
          const timer = setTimeout(() => {
            stop();
            reject(new Error('A match did not follow within a minute'));
          }, WAIT_MS);
          const stop = match.onSnapshot((d) => {
            if (d.exists !== there) return;
            clearTimeout(timer);
            stop();
            resolve(Date.now() - start);
          }, reject);
        });
      const onMs: number[] = [];
      const offMs: number[] = [];
      try {
        for (let i = 0; i < rounds; i++) {
          const on = until(true);
          await want.set({ igdbGameId, gameTitle: titles.get(igdbGameId), createdAt: new Date() });
          onMs.push(await on);
          const off = until(false);
          await want.delete();
          offMs.push(await off);
        }
      } finally {
        await want.delete();
      }
      return { onMs, offMs };
    }
  }
  return { onMs: [], offMs: [] };
}
