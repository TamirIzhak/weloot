import type { Firestore } from 'firebase-admin/firestore';
import type { CallableRequest } from 'firebase-functions/v2/https';

import {
  CONDITIONS,
  findCity,
  wantKey,
  type ListingInput,
  type PlatformKey,
  type SavedLocationInput,
  type UserProfile,
} from '@weloot/shared';

import { handlePublishListing } from '../listings/publishListing';

// Sample people, listings and want lists for trying the app on the **dev project only** (docs/CLOUD.md). Real users
// must never see these (PRD §1.2: no fake listings), so everything is labelled as a test and nothing here is
// exported from index.ts. The people have no sign-in, so nobody answers their chats.

/** Username and city (CBS code) of each test person. */
const PEOPLE = [
  ['Test_Noa', '5000'],
  ['Test_Omer', '8600'],
  ['Test_Maya', '4000'],
  ['Test_Itai', '3000'],
  ['Test_Yael', '9000'],
  ['Test_Daniel', '8300'],
  ['Test_Tamar', '7900'],
  ['Test_Amit', '7400'],
  ['Test_Shira', '70'],
  ['Test_Lior', '6400'],
  ['Test_Gal', '6600'],
  ['Test_Rotem', '6900'],
] as const;

/** Catalog titles exactly as IGDB writes them; ones the catalog doesn't have on that console are skipped. */
const GAMES: readonly (readonly [string, PlatformKey])[] = [
  ['Elden Ring', 'ps5'],
  ['God of War Ragnarök', 'ps5'],
  ["Marvel's Spider-Man 2", 'ps5'],
  ['Hogwarts Legacy', 'ps5'],
  ["Baldur's Gate 3", 'ps5'],
  ['Final Fantasy VII Rebirth', 'ps5'],
  ['Grand Theft Auto V', 'ps4'],
  ['Red Dead Redemption 2', 'ps4'],
  ['The Last of Us Part II', 'ps4'],
  ['Bloodborne', 'ps4'],
  ['Ghost of Tsushima', 'ps4'],
  ['Mario Kart World', 'switch2'],
  ['Donkey Kong Bananza', 'switch2'],
  ['The Legend of Zelda: Breath of the Wild', 'switch'],
  ['The Legend of Zelda: Tears of the Kingdom', 'switch'],
  ['Mario Kart 8 Deluxe', 'switch'],
  ['Super Mario Odyssey', 'switch'],
  ['Animal Crossing: New Horizons', 'switch'],
  ['Super Smash Bros. Ultimate', 'switch'],
  ['Halo Infinite', 'xbox_series'],
  ['Forza Horizon 5', 'xbox_series'],
  ['Starfield', 'xbox_series'],
  ['Elden Ring', 'xbox_series'],
  ['Gears 5', 'xbox_one'],
  ['Red Dead Redemption 2', 'xbox_one'],
  ['Cyberpunk 2077', 'ps5'],
];
const LISTINGS_EACH = 4;
const WANTS_EACH = 5;

const uidOf = (i: number) => `testperson${String(i + 1).padStart(2, '0')}`;
const TEST_UIDS = PEOPLE.map((_, i) => uidOf(i));
export const isTestPerson = (uid: string) => TEST_UIDS.includes(uid);
/** Fixed listing IDs, so running it twice adds nothing. */
const requestIdOf = (person: number, n: number) =>
  `testlisting${String(person * LISTINGS_EACH + n).padStart(6, '0')}`;

type FoundGame = { igdbGameId: number; title: string; platform: PlatformKey };

async function findGame(
  db: Firestore,
  [title, platform]: (typeof GAMES)[number],
): Promise<FoundGame[]> {
  const found = await db.collection('games').where('title', '==', title).get();
  const game = found.docs
    .filter((d) => (d.get('platforms') as string[]).includes(platform))
    // Editions can share a title: prefer one with a cover, then the most widely released.
    .sort(
      (a, b) =>
        Number(Boolean(b.get('coverImageId'))) - Number(Boolean(a.get('coverImageId'))) ||
        (b.get('platforms') as string[]).length - (a.get('platforms') as string[]).length,
    )[0];
  return game ? [{ igdbGameId: Number(game.id), title, platform }] : [];
}

/** Trade, sale and both, in turn, with varied conditions and prices. */
function listingOf(game: FoundGame, seed: number): ListingInput {
  const kind = seed % 3;
  const isForSale = kind !== 0;
  return {
    igdbGameId: game.igdbGameId,
    platform: game.platform,
    condition: CONDITIONS[seed % CONDITIONS.length] ?? CONDITIONS[0],
    hasCase: seed % 5 !== 0,
    notes: 'Test listing',
    isForTrade: kind !== 1,
    isForSale,
    ...(isForSale ? { askingPriceAgorot: (60 + (seed % 12) * 10) * 100 } : {}),
    swapFor: [],
    openToOffers: true,
    photoPaths: [],
  };
}

export async function addTestData(db: Firestore) {
  const games = (await Promise.all(GAMES.map((game) => findGame(db, game)))).flat();
  if (games.length < LISTINGS_EACH + WANTS_EACH) {
    throw new Error(`Only ${games.length} of the sample games are in the catalog: load it first`);
  }
  const pick = (i: number) => games[i % games.length] as FoundGame;
  const now = new Date();
  let listings = 0;
  let wants = 0;

  for (const [i, [username, cityId]] of PEOPLE.entries()) {
    const uid = uidOf(i);
    const city = findCity(cityId);
    if (!city) throw new Error(`Unknown city ${cityId}`);
    const user = db.collection('users').doc(uid);
    const usernameLower = username.toLowerCase();
    const batch = db.batch();
    batch.set(user, {
      username,
      usernameLower,
      ratingAvg: 0,
      ratingCount: 0,
      completedTrades: 0,
      createdAt: now,
      updatedAt: now,
    } satisfies Record<keyof Omit<UserProfile, 'deletedAt' | 'avatar' | 'photoPath'>, unknown>);
    batch.set(db.collection('usernames').doc(usernameLower), { uid });
    batch.set(user.collection('locations').doc('home'), {
      ...({
        label: 'Home',
        address: city.en,
        lat: city.lat,
        lng: city.lng,
        cityId,
        areaName: city.en,
      } satisfies SavedLocationInput),
      createdAt: now,
      updatedAt: now,
    });
    // Each person has the next few games on the list and wants the ones after those.
    const first = i * LISTINGS_EACH;
    for (let n = 0; n < WANTS_EACH; n++) {
      const { igdbGameId, platform, title } = pick(first + LISTINGS_EACH + n);
      const want = db.collection('wantlist').doc(uid).collection('items');
      batch.set(want.doc(wantKey(igdbGameId, platform)), {
        igdbGameId,
        platform,
        gameTitle: title,
        createdAt: now,
      });
      wants++;
    }
    await batch.commit();

    // The app's own publishing code, so test listings are exactly what a real one would be.
    const auth = { uid, token: { phone_number: 'test' } } as unknown as CallableRequest['auth'];
    for (let n = 0; n < LISTINGS_EACH; n++) {
      await handlePublishListing(
        auth,
        {
          listing: listingOf(pick(first + n), first + n + i),
          locationId: 'home',
          requestId: requestIdOf(i, n),
        },
        { db },
      );
      listings++;
    }
  }
  return { people: PEOPLE.length, listings, wants, gamesMissing: GAMES.length - games.length };
}

/** Removes the test people and everything they own. Chats you started with them stay in your inbox. */
export async function clearTestData(db: Firestore) {
  const owned = await db.collection('listings').where('userId', 'in', TEST_UIDS).get();
  const writer = db.bulkWriter();
  for (const listing of owned.docs) void writer.delete(listing.ref);
  for (const [username] of PEOPLE) {
    void writer.delete(db.collection('usernames').doc(username.toLowerCase()));
  }
  await writer.close();
  // Want lists before the rest: removing them also clears the matches on the other person's side.
  for (const name of ['wantlist', 'users', 'matches']) {
    for (const uid of TEST_UIDS) await db.recursiveDelete(db.collection(name).doc(uid));
  }
  return { people: PEOPLE.length, listings: owned.size };
}
