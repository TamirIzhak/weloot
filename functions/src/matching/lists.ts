import {
  FieldPath,
  FieldValue,
  type DocumentReference,
  type Firestore,
  type Transaction,
} from 'firebase-admin/firestore';

import {
  listingSchema,
  snapToArea,
  wantlistItemSchema,
  type MatchListing,
  type MatchWant,
} from '@weloot/shared';

// `matchLists/{uid}` (#315): everything matching needs to know about one person, in one document: what they want and
// what they list. A pair of people used to be matched from all their wants and listings, so each game a dealer with a
// thousand listings added read thousands of documents. Now it reads one for each side. Made when it's first needed, then
// kept by the same triggers that match. One document has room for about 5,000 games.

export type Lists = { wants: MatchWant[]; listings: MatchListing[] };

const listsRef = (db: Firestore, uid: string) => db.collection('matchLists').doc(uid);
const wantsRef = (db: Firestore, uid: string) =>
  db.collection('wantlist').doc(uid).collection('items');
const activeListings = (db: Firestore, uid: string) =>
  db.collection('listings').where('userId', '==', uid).where('status', '==', 'active');

function wantOf(data: unknown): MatchWant | null {
  const parsed = wantlistItemSchema.safeParse(data);
  if (!parsed.success) return null;
  const { igdbGameId, platform } = parsed.data;
  return { igdbGameId, ...(platform ? { platform } : {}) };
}

/** A listing as matching sees it, or null when it doesn't count (not active, or not a listing). */
export function matchListingOf(data: unknown): Omit<MatchListing, 'id'> | null {
  const parsed = data === undefined ? null : listingSchema.safeParse(data);
  if (!parsed?.success || parsed.data.status !== 'active') return null;
  const l = parsed.data;
  return {
    igdbGameId: l.igdbGameId,
    platform: l.platform,
    gameTitle: l.gameTitle,
    ...(l.alsoXboxOne ? { alsoXboxOne: true } : {}),
    hasPhotos: l.hasPhotos,
    isForTrade: l.isForTrade,
    lat: l.location.lat,
    lng: l.location.lng,
  };
}

type Saved = {
  wants?: Record<string, MatchWant>;
  listings?: Record<string, Omit<MatchListing, 'id'>>;
};

const fromSaved = ({ wants = {}, listings = {} }: Saved): Lists => ({
  wants: Object.values(wants),
  listings: Object.entries(listings).map(([id, listing]) => ({ ...listing, id })),
});

const entries = <T>(
  docs: readonly { id: string; data: () => unknown }[],
  read: (data: unknown) => T | null,
) =>
  Object.fromEntries(
    docs.flatMap((d) => {
      const value = read(d.data());
      return value ? [[d.id, value] as const] : [];
    }),
  );

/** One person's lists. `save` keeps them for next time, once the transaction has read all it needs. */
export async function readLists(
  tx: Transaction,
  db: Firestore,
  uid: string,
): Promise<Lists & { save: () => void }> {
  const ref = listsRef(db, uid);
  const saved = await tx.get(ref);
  if (saved.exists) return { ...fromSaved(saved.data() as Saved), save: () => undefined };
  const [wants, listings] = await Promise.all([
    tx.get(wantsRef(db, uid)),
    tx.get(activeListings(db, uid)),
  ]);
  const made = {
    wants: entries(wants.docs, wantOf),
    listings: entries(listings.docs, matchListingOf),
  };
  return {
    ...fromSaved(made),
    save: () => {
      if (wants.size + listings.size > 0) tx.set(ref, made);
    },
  };
}

/** What someone lists, outside a transaction. */
export async function listingsOf(db: Firestore, uid: string): Promise<MatchListing[]> {
  const saved = await listsRef(db, uid).get();
  if (saved.exists) return fromSaved(saved.data() as Saved).listings;
  const { docs } = await activeListings(db, uid).get();
  return fromSaved({ listings: entries(docs, matchListingOf) }).listings;
}

type Point = { lat: number; lng: number };

/** Where someone may swap: their saved addresses and their active listings, on the area grid. */
export async function placesOf(db: Firestore, uid: string): Promise<Point[]> {
  const [locations, listings] = await Promise.all([
    db.collection('users').doc(uid).collection('locations').get(),
    listingsOf(db, uid),
  ]);
  const points: Point[] = [];
  for (const d of locations.docs) {
    const lat: unknown = d.get('lat');
    const lng: unknown = d.get('lng');
    if (typeof lat === 'number' && typeof lng === 'number') points.push(snapToArea(lat, lng));
  }
  for (const { lat, lng } of listings) points.push(snapToArea(lat, lng));
  return points;
}

const NOT_FOUND = 5;
const TRIES = 5;
const WAIT_MS = 300;

/**
 * Copies one want or listing into its owner's lists, as it is now (events can arrive late or twice). Without lists
 * there's nothing to do: they're made from what's there when they're needed.
 */
async function copy(
  db: Firestore,
  uid: string,
  source: DocumentReference,
  field: keyof Saved,
  read: (data: unknown) => unknown,
): Promise<void> {
  for (let tried = 1; ; tried++) {
    try {
      await db.runTransaction(async (tx) => {
        const now = read((await tx.get(source)).data());
        tx.update(listsRef(db, uid), new FieldPath(field, source.id), now ?? FieldValue.delete());
      });
      return;
    } catch (error) {
      if ((error as { code?: unknown }).code === NOT_FOUND) return;
      if (tried === TRIES) throw error;
      await new Promise((resolve) => setTimeout(resolve, WAIT_MS * tried));
    }
  }
}

export const noteListing = (db: Firestore, uid: string, listingId: string) =>
  copy(db, uid, db.collection('listings').doc(listingId), 'listings', matchListingOf);

export const noteWant = (db: Firestore, uid: string, itemId: string) =>
  copy(db, uid, wantsRef(db, uid).doc(itemId), 'wants', wantOf);

/** Forgets someone's lists: they're made again from what's there. */
export const forgetLists = (db: Firestore, uid: string) => listsRef(db, uid).delete();
