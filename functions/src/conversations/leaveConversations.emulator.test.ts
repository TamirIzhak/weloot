import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

import { ACCOUNT_DELETED_REASON, leaveConversations } from './leaveConversations';

jest.mock('firebase-functions/v2/https', () => jest.requireActual('../testing/https'));

const db = getFirestore(getApps()[0] ?? initializeApp());
const NOW = new Date('2026-12-30T12:00:00Z');
const ts = Timestamp.fromDate(NOW);
const CONV = 'ownerGame_buyer';
const conv = db.doc(`conversations/${CONV}`);
const leave = leaveConversations(db, () => NOW);

const status = async (id: string) => (await db.doc(`listings/${id}`).get()).get('status');
const events = async () =>
  (await conv.collection('messages').get()).docs.map((d) => d.get('event'));

async function seed(
  extra: Record<string, unknown>,
  statuses: { owner: string; buyer: string } = { owner: 'reserved', buyer: 'reserved' },
) {
  await db
    .doc('listings/ownerGame')
    .set({ userId: 'owner', status: statuses.owner, updatedAt: ts });
  await db
    .doc('listings/buyerGame')
    .set({ userId: 'buyer', status: statuses.buyer, updatedAt: ts });
  await conv.set({
    listingId: 'ownerGame',
    ownerId: 'owner',
    otherId: 'buyer',
    participants: ['owner', 'buyer'],
    unread: { owner: 0, buyer: 0 },
    ...extra,
  });
}
const deal = (overrides: Record<string, unknown> = {}) => ({
  deal: {
    status: 'agreed',
    itemsOwner: ['ownerGame'],
    itemsOther: ['buyerGame'],
    cashAgorot: 0,
    confirmedBy: [],
    agreedAt: ts,
    ...overrides,
  },
});

async function clear() {
  await db.recursiveDelete(db.collection('conversations'));
  await db.recursiveDelete(db.collection('listings'));
}
beforeEach(clear);
afterAll(clear);

describe('leaveConversations (delete account)', () => {
  it('cancels an agreed deal, frees the other person’s game and removes the leaver’s', async () => {
    await seed(deal());
    await leave('buyer');

    expect(await status('ownerGame')).toBe('active');
    expect(await status('buyerGame')).toBe('removed');
    const data = (await conv.get()).data();
    expect(data?.deal).toMatchObject({ status: 'cancelled', cancelReason: ACCOUNT_DELETED_REASON });
    expect(data?.unread).toEqual({ owner: 1, buyer: 0 });
    expect(await events()).toEqual(['deal_cancelled']);
  });

  it.each(['owner', 'buyer'])('declines a pending offer when the %s leaves', async (leaver) => {
    await seed(
      { currentOfferId: 'o1', pendingOfferTo: 'owner' },
      { owner: 'active', buyer: 'active' },
    );
    await conv.collection('offers').doc('o1').set({ fromUid: 'buyer', status: 'pending' });
    await leave(leaver);

    expect((await conv.collection('offers').doc('o1').get()).get('status')).toBe('declined');
    expect((await conv.get()).get('pendingOfferTo')).toBeUndefined();
    expect(await events()).toEqual(['offer_invalidated']);
    // Active games aren't its job: removeListingsOf removes the leaver's, and the other's stay listed.
    expect(await status('ownerGame')).toBe('active');
  });

  it('leaves a deal waiting for the other person’s answer open', async () => {
    await seed(deal({ status: 'awaiting_confirmation', confirmedBy: ['owner'] }), {
      owner: 'traded',
      buyer: 'reserved',
    });
    await leave('owner');
    expect((await conv.get()).get('deal.status')).toBe('awaiting_confirmation');
    expect(await status('ownerGame')).toBe('traded');
    expect(await status('buyerGame')).toBe('reserved');
  });

  it('removes the leaver’s reserved game when the other person already confirmed', async () => {
    await seed(deal({ status: 'awaiting_confirmation', confirmedBy: ['owner'] }), {
      owner: 'traded',
      buyer: 'reserved',
    });
    await leave('buyer');
    expect(await status('buyerGame')).toBe('removed');
    expect((await conv.get()).get('deal.status')).toBe('awaiting_confirmation');
  });

  it('can run twice without repeating messages or touching relisted games', async () => {
    await seed(deal());
    await leave('buyer');
    await leave('buyer');
    expect(await events()).toEqual(['deal_cancelled']);
    expect(await status('ownerGame')).toBe('active');
  });

  it('doesn’t touch finished deals or other people’s conversations', async () => {
    await seed(deal({ status: 'completed' }), { owner: 'traded', buyer: 'traded' });
    await leave('buyer');
    await leave('stranger');
    expect((await conv.get()).get('deal.status')).toBe('completed');
    expect(await events()).toEqual([]);
  });
});
