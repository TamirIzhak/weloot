import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';
import { deleteObject, getBytes, ref, uploadBytes, uploadString } from 'firebase/storage';

import { createTestEnv } from './env';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await createTestEnv();
});

beforeEach(async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'listings/active1'), { userId: 'alice', status: 'active' });
    await setDoc(doc(db, 'listings/paused1'), { userId: 'alice', status: 'paused' });
    await setDoc(doc(db, 'listings/traded1'), { userId: 'alice', status: 'traded' });
    await setDoc(doc(db, 'conversations/c1'), { participants: ['alice', 'bob'] });
  });
});

afterEach(async () => {
  await env.clearStorage();
  await env.clearFirestore();
});

afterAll(async () => {
  await env.cleanup();
});

const JPEG = { contentType: 'image/jpeg' };
const photo = (size = 1024) => new Uint8Array(size);
const storageOf = (uid?: string) =>
  (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).storage();

async function seedPhoto(path: string) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await uploadBytes(ref(ctx.storage(), path), photo(), JPEG);
  });
}

describe('storage default deny', () => {
  it('denies everything outside listing photos', async () => {
    await assertFails(uploadString(ref(storageOf('alice'), 'users/alice/avatar.jpg'), 'x'));
    await assertFails(getBytes(ref(storageOf(), 'anything/else.jpg')));
  });
});

describe('listing photos (PRD W2)', () => {
  it('lets the owner upload JPEG photos 0–5 to an open listing', async () => {
    const storage = storageOf('alice');
    await assertSucceeds(uploadBytes(ref(storage, 'listings/active1/0.jpg'), photo(), JPEG));
    await assertSucceeds(uploadBytes(ref(storage, 'listings/active1/5.jpg'), photo(), JPEG));
    // The small copy for cards.
    await assertSucceeds(uploadBytes(ref(storage, 'listings/active1/5_s.jpg'), photo(), JPEG));
    await assertSucceeds(uploadBytes(ref(storage, 'listings/paused1/0.jpg'), photo(), JPEG));
  });

  it.each([
    ['another user', 'bob', 'listings/active1/0.jpg', JPEG, 1024],
    ['a guest', undefined, 'listings/active1/0.jpg', JPEG, 1024],
    ['a seventh photo', 'alice', 'listings/active1/6.jpg', JPEG, 1024],
    ['another file name', 'alice', 'listings/active1/cover.png', JPEG, 1024],
    ['another content type', 'alice', 'listings/active1/0.jpg', { contentType: 'image/png' }, 1024],
    ['a file over 5 MB', 'alice', 'listings/active1/0.jpg', JPEG, 5 * 1024 * 1024 + 1],
    ['a closed listing', 'alice', 'listings/traded1/0.jpg', JPEG, 1024],
    ['a listing that does not exist', 'alice', 'listings/nope/0.jpg', JPEG, 1024],
  ])('denies an upload by/with %s', async (_, uid, path, metadata, size) => {
    await assertFails(uploadBytes(ref(storageOf(uid), path), photo(size), metadata));
  });

  it('shows photos of active listings to everyone, others only to the owner', async () => {
    await seedPhoto('listings/active1/0.jpg');
    await seedPhoto('listings/paused1/0.jpg');
    await assertSucceeds(getBytes(ref(storageOf(), 'listings/active1/0.jpg')));
    await assertSucceeds(getBytes(ref(storageOf('bob'), 'listings/active1/0.jpg')));
    await assertSucceeds(getBytes(ref(storageOf('alice'), 'listings/paused1/0.jpg')));
    await assertFails(getBytes(ref(storageOf('bob'), 'listings/paused1/0.jpg')));
    await assertFails(getBytes(ref(storageOf(), 'listings/paused1/0.jpg')));
  });

  it('lets only the owner delete photos', async () => {
    await seedPhoto('listings/active1/0.jpg');
    await assertFails(deleteObject(ref(storageOf('bob'), 'listings/active1/0.jpg')));
    await assertSucceeds(deleteObject(ref(storageOf('alice'), 'listings/active1/0.jpg')));
  });
});

const named = (name: string) => ({
  contentType: 'application/octet-stream',
  contentDisposition: `attachment; filename*=UTF-8''${name}`,
});

describe('chat photos (#167)', () => {
  const PATH = 'conversations/c1/alice/a1b2c3d4.jpg';
  const FILE = 'conversations/c1/alice/a1b2c3d4';
  const DOWNLOAD = {
    contentType: 'application/pdf',
    contentDisposition: "attachment; filename*=UTF-8''receipt.pdf",
  };

  it('lets a participant add any file up to 10 MB, for the two of them', async () => {
    const file = photo(10 * 1024 * 1024);
    await assertSucceeds(uploadBytes(ref(storageOf('alice'), FILE), file, DOWNLOAD));
    await assertSucceeds(
      uploadBytes(ref(storageOf('alice'), `${FILE}5`), photo(), named('apk.txt')),
    );
    await assertSucceeds(getBytes(ref(storageOf('bob'), FILE)));
    await assertFails(getBytes(ref(storageOf('carol'), FILE)));
  });

  it('lets a participant add photos under their own name', async () => {
    await assertSucceeds(uploadBytes(ref(storageOf('alice'), PATH), photo(), JPEG));
  });

  it.each([
    ['someone else', 'carol', 'conversations/c1/carol/a1b2c3d4.jpg', JPEG, 1024],
    ['a guest', undefined, PATH, JPEG, 1024],
    ['the other participant, as the sender', 'bob', PATH, JPEG, 1024],
    ['another file name', 'alice', 'conversations/c1/alice/receipt.pdf', JPEG, 1024],
    ['a file that opens as a page', 'alice', FILE, { contentType: 'text/html' }, 1024],
    ['an app installer', 'alice', FILE, named('game.APK'), 1024],
    ['a program', 'alice', FILE, named('setup.exe.'), 1024],
    ['a file over 10 MB', 'alice', FILE, DOWNLOAD, 10 * 1024 * 1024 + 1],
    ['a file in another name', 'bob', FILE, DOWNLOAD, 1024],
    ['another content type', 'alice', PATH, { contentType: 'text/html' }, 1024],
    ['a file over 5 MB', 'alice', PATH, JPEG, 5 * 1024 * 1024 + 1],
    ['a conversation that does not exist', 'alice', 'conversations/c9/alice/a1b2c3d4.jpg', JPEG, 9],
  ])('denies an upload by/with %s', async (_, uid, path, metadata, size) => {
    await assertFails(uploadBytes(ref(storageOf(uid), path), photo(size), metadata));
  });

  it('shows them to the two participants only', async () => {
    await seedPhoto(PATH);
    await assertSucceeds(getBytes(ref(storageOf('alice'), PATH)));
    await assertSucceeds(getBytes(ref(storageOf('bob'), PATH)));
    await assertFails(getBytes(ref(storageOf('carol'), PATH)));
    await assertFails(getBytes(ref(storageOf(), PATH)));
  });

  it('lets nobody replace or delete one', async () => {
    await seedPhoto(PATH);
    await assertFails(uploadBytes(ref(storageOf('alice'), PATH), photo(), JPEG));
    await assertFails(deleteObject(ref(storageOf('alice'), PATH)));
  });
});

describe('feedback screenshots', () => {
  const PATH = 'feedback/alice/a1b2c3d4.jpg';

  it('lets people add their own, and nobody open one', async () => {
    await assertSucceeds(uploadBytes(ref(storageOf('alice'), PATH), photo(), JPEG));
    await assertFails(getBytes(ref(storageOf('alice'), PATH)));
    await assertFails(getBytes(ref(storageOf('bob'), PATH)));
    await assertFails(uploadBytes(ref(storageOf('alice'), PATH), photo(), JPEG));
  });

  it('denies guests, other people’s folders, other types and big files', async () => {
    const big = photo(5 * 1024 * 1024 + 1);
    await assertFails(uploadBytes(ref(storageOf(), PATH), photo(), JPEG));
    await assertFails(uploadBytes(ref(storageOf('bob'), PATH), photo(), JPEG));
    await assertFails(
      uploadBytes(ref(storageOf('alice'), PATH), photo(), { contentType: 'text/html' }),
    );
    await assertFails(uploadBytes(ref(storageOf('alice'), PATH), big, JPEG));
  });
});

describe('profile photos (#232)', () => {
  it('lets people put up, replace and delete their own, for everyone to see', async () => {
    const mine = ref(storageOf('alice'), 'avatars/alice/0.jpg');
    await assertSucceeds(uploadBytes(mine, photo(), JPEG));
    await assertSucceeds(uploadBytes(mine, photo(2048), JPEG));
    await assertSucceeds(getBytes(ref(storageOf(), 'avatars/alice/0.jpg')));
    await assertSucceeds(deleteObject(mine));
  });

  it('denies other people, other names, other types and big files', async () => {
    await seedPhoto('avatars/alice/0.jpg');
    await assertFails(uploadBytes(ref(storageOf('bob'), 'avatars/alice/0.jpg'), photo(), JPEG));
    await assertFails(deleteObject(ref(storageOf('bob'), 'avatars/alice/0.jpg')));
    await assertFails(uploadBytes(ref(storageOf(), 'avatars/alice/1.jpg'), photo(), JPEG));
    await assertFails(uploadBytes(ref(storageOf('alice'), 'avatars/alice/2.jpg'), photo(), JPEG));
    await assertFails(
      uploadBytes(ref(storageOf('alice'), 'avatars/alice/1.jpg'), photo(), {
        contentType: 'image/svg+xml',
      }),
    );
    await assertFails(
      uploadBytes(ref(storageOf('alice'), 'avatars/alice/1.jpg'), photo(1024 * 1024 + 1), JPEG),
    );
  });
});
