import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  deleteField,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';

import { createTestEnv } from './env';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await createTestEnv();
});

afterEach(async () => {
  await env.clearFirestore();
});

afterAll(async () => {
  await env.cleanup();
});

function profile(username: string, overrides: Record<string, unknown> = {}) {
  return {
    username,
    usernameLower: username.toLowerCase(),
    ratingAvg: 0,
    ratingCount: 0,
    completedTrades: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

/** Settings as the app writes them; an override of `undefined` leaves that field out. */
function settings(overrides: Record<string, unknown> = {}) {
  const data: Record<string, unknown> = {
    preferredLanguage: 'he',
    tosVersion: '2026-10-draft',
    tosAcceptedAt: serverTimestamp(),
    ageConfirmed: true,
    firstName: 'Alice',
    lastName: 'Ben-David',
    email: 'alice@example.com',
    marketingOptIn: false,
    fcmTokens: [],
    blockedUserIds: [],
    searchRadiusKm: 25,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  };
  return Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));
}

type SetupOptions = {
  profile?: Record<string, unknown>;
  settings?: Record<string, unknown>;
  claimUid?: string;
  claimId?: string;
  skip?: 'claim' | 'profile' | 'settings';
};

/** The app's profile-setup batch, optionally tampered with. */
function setupBatch(db: Firestore, uid: string, username: string, opts: SetupOptions = {}) {
  const batch = writeBatch(db);
  if (opts.skip !== 'claim') {
    batch.set(doc(db, 'usernames', opts.claimId ?? username.toLowerCase()), {
      uid: opts.claimUid ?? uid,
    });
  }
  if (opts.skip !== 'profile') batch.set(doc(db, 'users', uid), profile(username, opts.profile));
  if (opts.skip !== 'settings') {
    batch.set(doc(db, 'users', uid, 'private', 'settings'), settings(opts.settings));
  }
  return batch.commit();
}

// The test contexts return the compat Firestore type; at runtime it works with the modular API (writeBatch too).
const as = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;
const guest = () => env.unauthenticatedContext().firestore() as unknown as Firestore;

describe('profile setup batch', () => {
  it('lets a signed-in user claim a username and create their profile and settings', async () => {
    await assertSucceeds(setupBatch(as('alice'), 'alice', 'Alice_1'));
  });

  it('accepts names in Hebrew and with apostrophes', async () => {
    await assertSucceeds(
      setupBatch(as('alice'), 'alice', 'Alice_1', {
        settings: { firstName: 'דנה', lastName: "O'Neil" },
      }),
    );
  });

  it('records an explicit opt-in to promotions with the server time', async () => {
    await assertSucceeds(
      setupBatch(as('alice'), 'alice', 'Alice_1', {
        settings: { marketingOptIn: true, marketingOptInAt: serverTimestamp() },
      }),
    );
  });

  it('denies guests', async () => {
    await assertFails(setupBatch(guest(), 'alice', 'Alice_1'));
  });

  it('denies a profile without its username claim, a claim without a profile, and settings alone', async () => {
    await assertFails(setupBatch(as('alice'), 'alice', 'Alice_1', { skip: 'claim' }));
    await assertFails(setupBatch(as('alice'), 'alice', 'Alice_1', { skip: 'profile' }));
    await assertFails(setDoc(doc(as('alice'), 'users/alice/private/settings'), settings()));
  });

  it("denies writing someone else's profile or claiming a name for someone else", async () => {
    await assertFails(setupBatch(as('mallory'), 'alice', 'Alice_1'));
    await assertFails(setupBatch(as('alice'), 'alice', 'Alice_1', { claimUid: 'bob' }));
  });

  it('denies a username that is already taken, in any letter case', async () => {
    await assertSucceeds(setupBatch(as('alice'), 'alice', 'Gamer'));
    await assertFails(setupBatch(as('bob'), 'bob', 'Gamer'));
    await assertFails(setupBatch(as('bob'), 'bob', 'GAMER'));
  });

  it("denies a claim id that doesn't match the profile's username", async () => {
    await assertFails(setupBatch(as('alice'), 'alice', 'Alice_1', { claimId: 'someone_else' }));
  });

  it.each([
    ['too short', 'ab'],
    ['too long', 'a'.repeat(21)],
    ['a space', 'two words'],
    ['a symbol', 'alice!'],
    ['Hebrew letters', 'גיימר_1'],
  ])('denies a username with %s', async (_, username) => {
    await assertFails(setupBatch(as('alice'), 'alice', username));
  });

  it.each<[string, Record<string, unknown>]>([
    ['a usernameLower mismatch', { usernameLower: 'bob' }],
    ['a non-zero rating', { ratingAvg: 5 }],
    ['a non-zero rating count', { ratingCount: 3 }],
    ['non-zero trades', { completedTrades: 10 }],
    ['a client createdAt', { createdAt: Timestamp.fromMillis(0) }],
    ['a city (location is asked only when posting)', { cityId: '5000' }],
    ['a location', { geo: { lat: 32.085, lng: 34.782, geohash: 'sv8wr' } }],
    ['a phone number', { phoneE164: '+972500000001' }],
  ])('denies a profile with %s', async (_, overrides) => {
    await assertFails(setupBatch(as('alice'), 'alice', 'Alice_1', { profile: overrides }));
  });

  it.each<[string, Record<string, unknown>]>([
    ['an unknown language', { preferredLanguage: 'fr' }],
    ['age not confirmed', { ageConfirmed: false }],
    ['an empty TOS version', { tosVersion: '' }],
    ['a client tosAcceptedAt', { tosAcceptedAt: Timestamp.fromMillis(0) }],
    ['prefilled push tokens', { fcmTokens: ['x'] }],
    ['a prefilled block list', { blockedUserIds: ['bob'] }],
    ['a radius out of range', { searchRadiusKm: 500 }],
    ['a fractional radius', { searchRadiusKm: 2.5 }],
    ['an extra field', { isAdmin: true }],
    ['no first name', { firstName: undefined }],
    ['no last name', { lastName: undefined }],
    ['an empty name', { firstName: '' }],
    ['a name with digits', { lastName: 'Cohen2' }],
    ['a name starting with a space', { firstName: ' Alice' }],
    ['a very long name', { lastName: 'a'.repeat(41) }],
    ['no email', { email: undefined }],
    ['an invalid email', { email: 'alice-at-example.com' }],
    ['an email with spaces', { email: 'alice @example.com' }],
    ['an upper-case email', { email: 'Alice@Example.com' }],
    ['a very long email', { email: `${'a'.repeat(250)}@x.io` }],
    ['a non-boolean opt-in', { marketingOptIn: 'yes' }],
    ['an opt-in without its time', { marketingOptIn: true }],
    [
      'an opt-in with a client time',
      { marketingOptIn: true, marketingOptInAt: Timestamp.fromMillis(0) },
    ],
    ['an opt-in time without opting in', { marketingOptInAt: serverTimestamp() }],
  ])('denies settings with %s', async (_, overrides) => {
    await assertFails(setupBatch(as('alice'), 'alice', 'Alice_1', { settings: overrides }));
  });
});

/** Moves the setup docs' timestamps into the past, so a write that leaves them unchanged can't match request.time. */
async function ageSetupDocs(uid: string) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const old = Timestamp.fromMillis(1_000);
    await updateDoc(doc(ctx.firestore(), 'users', uid), { createdAt: old, updatedAt: old });
    await updateDoc(doc(ctx.firestore(), 'users', uid, 'private', 'settings'), {
      createdAt: old,
      updatedAt: old,
    });
  });
}

describe('after setup', () => {
  beforeEach(async () => {
    await setupBatch(as('alice'), 'alice', 'Alice_1');
    await ageSetupDocs('alice');
  });

  it('lets anyone, guests included, read a public profile and check a username', async () => {
    await assertSucceeds(getDoc(doc(guest(), 'users', 'alice')));
    await assertSucceeds(getDoc(doc(guest(), 'usernames', 'alice_1')));
    await assertSucceeds(getDoc(doc(guest(), 'usernames', 'free_name')));
  });

  it('denies listing usernames', async () => {
    await assertFails(getDocs(collection(guest(), 'usernames')));
  });

  it('keeps settings private to their owner', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'users/alice/private/settings')));
    await assertFails(getDoc(doc(as('bob'), 'users/alice/private/settings')));
    await assertFails(getDoc(doc(guest(), 'users/alice/private/settings')));
  });

  it('denies claiming a second username', async () => {
    await assertFails(setDoc(doc(as('alice'), 'usernames', 'alice_2'), { uid: 'alice' }));
    await assertFails(setupBatch(as('alice'), 'alice', 'Alice_2'));
  });

  it('lets the owner switch notification kinds on and off, nothing else in them (#27)', async () => {
    const db = as('alice');
    const settings = doc(db, 'users/alice/private/settings');
    await assertSucceeds(
      updateDoc(settings, {
        notificationPrefs: { offers: false, messages: true },
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      updateDoc(settings, { notificationPrefs: { marketing: true }, updatedAt: serverTimestamp() }),
    );
    await assertFails(
      updateDoc(settings, { notificationPrefs: { offers: 'yes' }, updatedAt: serverTimestamp() }),
    );
    // Device tokens are registered by a function, never written by the client.
    await assertFails(updateDoc(settings, { fcmTokens: ['abc'], updatedAt: serverTimestamp() }));
  });

  it('denies profile edits, deletes, and settings changes without a fresh updatedAt', async () => {
    const db = as('alice');
    await assertFails(updateDoc(doc(db, 'users/alice'), { ratingAvg: 5 }));
    // Trade counts only come from completed deals (functions, #47).
    await assertFails(updateDoc(doc(db, 'users/alice'), { completedTrades: 10 }));
    await assertFails(updateDoc(doc(db, 'users/alice'), { ratingCount: 1 }));
    await assertFails(updateDoc(doc(db, 'users/alice'), { username: 'Mallory' }));
    await assertFails(deleteDoc(doc(db, 'users/alice')));
    await assertFails(setDoc(doc(db, 'usernames/alice_1'), { uid: 'alice' }));
    await assertFails(deleteDoc(doc(db, 'usernames/alice_1')));
    await assertFails(updateDoc(doc(db, 'users/alice/private/settings'), { searchRadiusKm: 50 }));
    await assertFails(deleteDoc(doc(db, 'users/alice/private/settings')));
  });

  it("denies a squatter taking a released-looking name or another user's claim", async () => {
    await assertFails(setDoc(doc(as('bob'), 'usernames', 'alice_1'), { uid: 'bob' }));
  });
});

describe('settings updates (PRD §9-D)', () => {
  const SETTINGS = 'users/alice/private/settings';

  beforeEach(async () => {
    await setupBatch(as('alice'), 'alice', 'Alice_1');
    await ageSetupDocs('alice');
  });

  const change = (db: Firestore, data: Record<string, unknown>) =>
    updateDoc(doc(db, SETTINGS), { ...data, updatedAt: serverTimestamp() });

  it('lets the owner change language and search radius', async () => {
    await assertSucceeds(change(as('alice'), { preferredLanguage: 'en' }));
    await assertSucceeds(change(as('alice'), { searchRadiusKm: 50 }));
  });

  it('records opting in to promotions with the server time, and removes it on opting out', async () => {
    await assertSucceeds(
      change(as('alice'), { marketingOptIn: true, marketingOptInAt: serverTimestamp() }),
    );
    // Other edits keep the original consent time.
    await assertSucceeds(change(as('alice'), { searchRadiusKm: 10 }));
    await assertSucceeds(
      change(as('alice'), { marketingOptIn: false, marketingOptInAt: deleteField() }),
    );
  });

  it.each<[string, Record<string, unknown>]>([
    ['an opt-in without its time', { marketingOptIn: true }],
    [
      'an opt-in with a client time',
      { marketingOptIn: true, marketingOptInAt: Timestamp.fromMillis(0) },
    ],
    [
      'an opt-out that keeps the old time',
      { marketingOptIn: false, marketingOptInAt: serverTimestamp() },
    ],
    ['an unknown language', { preferredLanguage: 'fr' }],
    ['a radius out of range', { searchRadiusKm: 0 }],
    ['a fractional radius', { searchRadiusKm: 2.5 }],
    ['a new email', { email: 'mallory@example.com' }],
    ['new names', { firstName: 'Mallory' }],
    ['push tokens', { fcmTokens: ['token'] }],
    ['a block list', { blockedUserIds: ['bob'] }],
    ['a new TOS acceptance', { tosVersion: 'v2' }],
  ])('denies %s', async (_, data) => {
    await assertFails(change(as('alice'), data));
  });

  it("denies changing someone else's settings", async () => {
    await assertFails(change(as('bob'), { searchRadiusKm: 50 }));
  });
});

describe('usernames', () => {
  it('stay claimed', async () => {
    await setupBatch(as('alice'), 'alice', 'Alice_1');
    await assertFails(setDoc(doc(as('bob'), 'usernames', 'alice_1'), { uid: 'bob' }));
  });

  it('does not open other docs under a profile', async () => {
    await assertFails(getDoc(doc(as('alice'), 'users/alice/private/other')));
    await assertFails(setDoc(doc(as('alice'), 'users/alice/private/other'), { x: 1 }));
  });
});

describe('profile picture (#232)', () => {
  const picture = (uid: string, data: Record<string, unknown>) =>
    updateDoc(doc(as(uid), 'users/alice'), { updatedAt: serverTimestamp(), ...data });

  beforeEach(async () => {
    await setupBatch(as('alice'), 'alice', 'Alice_1');
  });

  it('lets people choose a character or their own photo, and take the photo off', async () => {
    await assertSucceeds(picture('alice', { avatar: 'fox' }));
    await assertSucceeds(picture('alice', { photoPath: 'avatars/alice/0.jpg' }));
    await assertSucceeds(picture('alice', { avatar: 'owl', photoPath: deleteField() }));
  });

  it('denies other people, other places and anything else on the profile', async () => {
    await assertFails(picture('bob', { avatar: 'fox' }));
    await assertFails(picture('alice', { photoPath: 'avatars/bob/0.jpg' }));
    await assertFails(picture('alice', { photoPath: 'https://example.com/x.jpg' }));
    await assertFails(picture('alice', { avatar: 'Not a character!' }));
    await assertFails(picture('alice', { avatar: 'fox', ratingAvg: 5 }));
    await assertFails(picture('alice', { avatar: 'fox', username: 'Other' }));
    await assertFails(picture('alice', { avatar: 'fox', updatedAt: Timestamp.fromMillis(0) }));
  });
});
