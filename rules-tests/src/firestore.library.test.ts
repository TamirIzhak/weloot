import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  type Firestore,
} from 'firebase/firestore';

import { createTestEnv } from './env';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await createTestEnv();
});

beforeEach(async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'games/119133'), {
      title: 'Elden Ring',
      platforms: ['ps4', 'ps5'],
      coverImageId: 'co4jni',
    });
  });
});

afterEach(async () => {
  await env.clearFirestore();
});

afterAll(async () => {
  await env.cleanup();
});

const as = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;
const guest = () => env.unauthenticatedContext().firestore() as unknown as Firestore;

const game = (overrides: Record<string, unknown> = {}) => ({
  igdbGameId: 119133,
  platform: 'ps5',
  gameTitle: 'Elden Ring',
  coverImageId: 'co4jni',
  createdAt: serverTimestamp(),
  ...overrides,
});
const owned = (db: Firestore, uid: string, id: string) => doc(db, `library/${uid}/games/${id}`);

describe('library', () => {
  it('is the owner’s alone', async () => {
    const mine = owned(as('alice'), 'alice', '119133_ps5');
    await assertSucceeds(setDoc(mine, game()));
    await assertSucceeds(getDoc(mine));
    await assertFails(getDoc(owned(as('bob'), 'alice', '119133_ps5')));
    await assertFails(getDoc(owned(guest(), 'alice', '119133_ps5')));
    await assertFails(setDoc(owned(as('bob'), 'alice', '119133_ps4'), game({ platform: 'ps4' })));
    await assertSucceeds(deleteDoc(mine));
  });

  it('only takes real catalog games, as the catalog has them', async () => {
    const db = as('alice');
    await assertFails(setDoc(owned(db, 'alice', '999_ps5'), game({ igdbGameId: 999 })));
    await assertFails(setDoc(owned(db, 'alice', '119133_switch'), game({ platform: 'switch' })));
    await assertFails(setDoc(owned(db, 'alice', '119133_ps4'), game()));
    await assertFails(setDoc(owned(db, 'alice', '119133_ps5'), game({ gameTitle: 'Free' })));
    await assertFails(setDoc(owned(db, 'alice', '119133_ps5'), game({ coverImageId: 'x' })));
    await assertFails(setDoc(owned(db, 'alice', '119133_ps5'), game({ extra: 1 })));
  });
});

describe('quickMatch', () => {
  it('keeps the owner’s consoles and hidden games, and nothing else', async () => {
    const mine = doc(as('alice'), 'quickMatch/alice');
    await assertSucceeds(setDoc(mine, { platforms: ['ps5'] }, { merge: true }));
    await assertSucceeds(setDoc(mine, { hidden: [1, 2] }, { merge: true }));
    await assertSucceeds(getDoc(mine));
    await assertFails(setDoc(mine, { admin: true }, { merge: true }));
    await assertFails(setDoc(mine, { hidden: Array.from({ length: 2001 }, (_, i) => i) }));
    await assertFails(getDoc(doc(as('bob'), 'quickMatch/alice')));
    await assertFails(setDoc(doc(as('bob'), 'quickMatch/alice'), { hidden: [] }));
  });
});
