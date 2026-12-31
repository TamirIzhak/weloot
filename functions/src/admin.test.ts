import { deleteApp, getApps, initializeApp } from 'firebase-admin/app';

import { adminBucket, adminDb } from './admin';

// Its key library doesn't load under Jest, and this isn't about it.
jest.mock('firebase-admin/auth', () => ({ getAuth: jest.fn() }));

afterEach(async () => {
  await Promise.all(getApps().map(deleteApp));
  delete process.env.FIREBASE_CONFIG;
});

it('uses our own app when firebase-functions opened its own first', () => {
  // What a signed-in call does before our code runs. Taking that app broke every photo sent in a chat.
  process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'demo-weloot',
    storageBucket: 'demo-weloot.appspot.com',
  });
  initializeApp({ projectId: 'demo-weloot' }, '__FIREBASE_FUNCTIONS_SDK__');
  adminDb();
  expect(adminBucket().name).toBe('demo-weloot.appspot.com');
  expect(getApps().map(({ name }) => name)).toContain('[DEFAULT]');
});
