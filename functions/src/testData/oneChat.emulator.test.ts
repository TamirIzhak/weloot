import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import type { CallableRequest } from 'firebase-functions/v2/https';

import { handleDealAction } from '../conversations/deals';
import { oneChat } from './oneChat';

jest.mock('firebase-functions/v2/https', () => jest.requireActual('../testing/https'));

const db = getFirestore(getApps()[0] ?? initializeApp());
const ts = Timestamp.fromDate(new Date('2026-12-25T12:00:00Z'));
const clear = async () => {
  for (const name of ['conversations', 'listings', 'users', 'library'])
    await db.recursiveDelete(db.collection(name));
};
beforeEach(clear);
afterAll(clear);

const chat = (id: string, extra: object) =>
  db.doc(`conversations/${id}`).set({
    listingId: 'l1',
    ownerId: 'dana',
    otherId: 'bob',
    participants: ['dana', 'bob'],
    openedWith: 'offer',
    unread: { dana: 0, bob: 0 },
    updatedAt: ts,
    ...extra,
  });
const offer = (status: string) => ({
  fromUid: 'bob',
  toUid: 'dana',
  itemsFrom: ['l2'],
  itemsTo: ['l1'],
  listingIds: ['l2', 'l1'],
  items: {},
  cashAgorot: 0,
  status,
  expiresAt: ts,
});
const deal = (extra: object) => ({
  status: 'agreed',
  itemsOwner: ['l1'],
  itemsOther: ['l2'],
  cashAgorot: 0,
  confirmedBy: [],
  fulfillmentMethod: 'in_person',
  agreedAt: ts,
  ...extra,
});
const open = async (id: string) => (await db.doc(`conversations/${id}`).get()).get('open');

describe('one-chat job', () => {
  it('moves the offer and the deal of an older chat, which goes on from there', async () => {
    for (const [id, userId] of [
      ['l1', 'dana'],
      ['l2', 'bob'],
    ])
      await db.doc(`listings/${id}`).set({
        userId,
        status: 'reserved',
        igdbGameId: 1,
        gameTitle: 'Game',
        platform: 'ps5',
      });
    await chat('waiting', { currentOfferId: 'o1', pendingOfferTo: 'dana' });
    await db.doc('conversations/waiting/offers/o1').set(offer('pending'));
    await chat('deal', { deal: deal({ offerId: 'o2' }) });
    await db.doc('conversations/deal/offers/o2').set(offer('accepted'));
    await db.doc('library/bob/games/1_ps5').set({ fromDeal: 'deal' });
    await chat('talk', {});

    await expect(oneChat(db)).resolves.toEqual({ chats: 3, deals: 1, open: 2 });
    expect(await open('waiting')).toMatchObject({ o1: { state: 'pending', waitsFor: ['dana'] } });
    expect(await open('deal')).toMatchObject({ o2: { state: 'agreed', waitsFor: [] } });
    expect(await open('talk')).toEqual({});
    expect((await db.doc('conversations/talk').get()).get('game')).toMatchObject({
      listingId: 'l1',
      gameTitle: 'Game',
    });
    expect((await db.doc('library/bob/games/1_ps5').get()).get('fromDeal')).toBe('o2');
    expect((await db.doc('conversations/deal').get()).get('deal')).toBeUndefined();

    const auth = { uid: 'bob', token: { phone_number: '+972541234567' }, rawToken: 'raw' };
    await expect(
      handleDealAction(
        auth as unknown as CallableRequest['auth'],
        { conversationId: 'deal', offerId: 'o2', action: 'confirm' },
        { db },
      ),
    ).resolves.toEqual({ status: 'awaiting_confirmation' });
    await expect(oneChat(db)).resolves.toEqual({ chats: 0, deals: 0, open: 0 });
  });

  it('gives a deal without an offer one of its own', async () => {
    await db.doc('listings/l1').set({
      userId: 'dana',
      status: 'traded',
      igdbGameId: 1,
      gameTitle: 'Game',
      platform: 'ps5',
    });
    await chat('c', {
      deal: deal({ status: 'awaiting_confirmation', confirmedBy: ['dana'], itemsOther: [] }),
    });
    await expect(oneChat(db)).resolves.toEqual({ chats: 1, deals: 1, open: 1 });
    expect(Object.values(await open('c'))).toMatchObject([
      { state: 'awaiting_confirmation', waitsFor: ['bob'], itemsFrom: ['l1'] },
    ]);
  });
});
