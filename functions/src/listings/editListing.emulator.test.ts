import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import type { CallableRequest } from 'firebase-functions/v2/https';

import { handleEditListing } from './editListing';

jest.mock('firebase-functions/v2/https', () => jest.requireActual('../testing/https'));

const db = getFirestore(getApps()[0] ?? initializeApp());
const trader = (uid: string) =>
  ({
    uid,
    token: { phone_number: '+972541234567' },
    rawToken: 'raw',
  }) as unknown as CallableRequest['auth'];

const SALE = {
  condition: 'good',
  hasCase: false,
  notes: ' Small scratch ',
  isForTrade: false,
  isForSale: true,
  askingPriceAgorot: 12000,
};
const edit = (changes: Record<string, unknown>, uid = 'edit-owner') =>
  handleEditListing(trader(uid), { listingId: 'edit-1', changes }, { db });
const listing = async () => (await db.doc('listings/edit-1').get()).data();
const seed = (fields: Record<string, unknown> = {}) =>
  db.doc('listings/edit-1').set({
    userId: 'edit-owner',
    status: 'active',
    igdbGameId: 1,
    platform: 'ps5',
    condition: 'like_new',
    hasCase: true,
    notes: '',
    isForTrade: true,
    isForSale: false,
    swapFor: [],
    openToOffers: true,
    photoPaths: ['a.jpg'],
    ...fields,
  });

beforeEach(async () => {
  await seed();
});
afterAll(async () => {
  await db.doc('listings/edit-1').delete();
});

describe('editListing', () => {
  it('changes the terms and leaves the game, photos and status', async () => {
    await expect(edit(SALE)).resolves.toEqual({ ok: true });
    expect(await listing()).toMatchObject({
      ...SALE,
      notes: 'Small scratch',
      swapFor: [],
      openToOffers: true,
      igdbGameId: 1,
      platform: 'ps5',
      photoPaths: ['a.jpg'],
      status: 'active',
    });
  });

  it('drops the price when it is no longer for sale', async () => {
    await seed({ isForSale: true, askingPriceAgorot: 12000 });
    await edit({ condition: 'good', hasCase: true, notes: '', isForTrade: true, isForSale: false });
    expect(await listing()).not.toHaveProperty('askingPriceAgorot');
  });

  it('refuses someone else, a listing in a deal, and a sale without a price', async () => {
    await expect(edit(SALE, 'edit-other')).rejects.toMatchObject({
      details: { reason: 'notOwner' },
    });
    await expect(edit({ ...SALE, askingPriceAgorot: undefined })).rejects.toMatchObject({
      details: { reason: 'invalidInput' },
    });
    await seed({ status: 'reserved' });
    await expect(edit(SALE)).rejects.toMatchObject({ details: { reason: 'notOpen' } });
    expect(await listing()).toMatchObject({ condition: 'like_new' });
  });
});
