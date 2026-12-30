import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import type { CallableRequest } from 'firebase-functions/v2/https';

import { deleteFeedbackOf, FEEDBACK_PER_DAY, handleSendFeedback } from './feedback';

jest.mock('firebase-functions/v2/https', () => jest.requireActual('../testing/https'));

if (!getApps().length) initializeApp({ projectId: 'demo-weloot' });
const db = getFirestore();

const alice = { uid: 'fb-alice' } as CallableRequest['auth'];
const INPUT = {
  kind: 'bug',
  text: 'The map is empty',
  app: { version: '0.6.0', os: 'android 15', language: 'he' },
};
const PATH = 'feedback/fb-alice/a1b2c3d4.jpg';
const deps = { db, fileExists: async (path: string) => path === PATH };
const all = async () => (await db.collection('feedback').get()).docs.map((doc) => doc.data());

beforeEach(async () => {
  await db.recursiveDelete(db.collection('feedback'));
  await db.recursiveDelete(db.collection('rateLimits'));
});

describe('sendFeedback', () => {
  it('saves a message with its sender, contact and screenshots', async () => {
    await handleSendFeedback(
      alice,
      { ...INPUT, contact: 'a@example.com', photoIds: ['a1b2c3d4'] },
      deps,
    );
    expect(await all()).toEqual([
      expect.objectContaining({
        ...INPUT,
        userId: 'fb-alice',
        contact: 'a@example.com',
        photoPaths: [PATH],
        status: 'new',
      }),
    ]);
  });

  it('takes a message from a guest, without screenshots', async () => {
    await handleSendFeedback(undefined, INPUT, deps);
    const [saved] = await all();
    expect(saved).toMatchObject(INPUT);
    expect(saved).not.toHaveProperty('userId');
    await expect(
      handleSendFeedback(undefined, { ...INPUT, photoIds: ['a1b2c3d4'] }, deps),
    ).rejects.toMatchObject({ details: { reason: 'invalidInput' } });
  });

  it('refuses an empty message and a screenshot that was not uploaded', async () => {
    for (const change of [{ text: ' ' }, { photoIds: ['zzzzzzzz'] }]) {
      await expect(handleSendFeedback(alice, { ...INPUT, ...change }, deps)).rejects.toMatchObject({
        details: { reason: 'invalidInput' },
      });
    }
    expect(await all()).toEqual([]);
  });

  it('stops after the daily limit', async () => {
    for (let i = 0; i < FEEDBACK_PER_DAY.max; i++) await handleSendFeedback(alice, INPUT, deps);
    await expect(handleSendFeedback(alice, INPUT, deps)).rejects.toMatchObject({
      details: { reason: 'rateLimited' },
    });
  });

  it('goes with the account', async () => {
    await handleSendFeedback(alice, INPUT, deps);
    await handleSendFeedback(undefined, INPUT, deps);
    const deleteFiles = jest.fn(async () => undefined);
    await deleteFeedbackOf(db, deleteFiles)('fb-alice');
    expect(await all()).toHaveLength(1);
    expect(deleteFiles).toHaveBeenCalledWith('feedback/fb-alice/');
  });
});
