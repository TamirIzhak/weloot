import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

import { GAME_DETAILS_MAX_AGE_MS } from '@weloot/shared';

import { handleGameDetails, toAgeRating } from './gameDetails';

jest.mock('firebase-functions', () => ({ logger: { info: jest.fn(), warn: jest.fn() } }));
jest.mock('firebase-functions/v2/https', () => jest.requireActual('../testing/https'));

const db = getFirestore(getApps()[0] ?? initializeApp());
const rated = (name: string, rating: string) => ({
  id: 1,
  organization: { id: 1, name },
  rating_category: { id: 1, rating },
});
const ROW = {
  id: 1877,
  summary: ' An open-world story. ',
  age_ratings: [rated('ESRB', 'M'), rated('PEGI', '18')],
};
const RESULT = {
  summary: 'An open-world story.',
  ageRating: { system: 'PEGI', label: '18', minAge: 18 },
};

async function clear() {
  await db.recursiveDelete(db.collection('gameDetails'));
  await db.recursiveDelete(db.collection('games'));
}
beforeEach(async () => {
  await clear();
  await db.doc('games/1877').set({ title: 'Cyberpunk 2077' });
});
afterAll(clear);

describe('toAgeRating', () => {
  it('prefers PEGI, written as a number or a word', () => {
    expect(toAgeRating(ROW.age_ratings)).toEqual(RESULT.ageRating);
    expect(toAgeRating([rated('PEGI', 'Twelve')])).toMatchObject({ label: '12', minAge: 12 });
  });

  it('falls back to ESRB', () => {
    expect(toAgeRating([rated('USK', '16'), rated('ESRB', 'E10')])).toEqual({
      system: 'ESRB',
      label: 'E10+',
      minAge: 10,
    });
  });

  it('says nothing when the rating is unknown or pending', () => {
    expect(toAgeRating([rated('ESRB', 'RP'), rated('CERO', 'D'), { id: 3 }])).toBeUndefined();
    expect(toAgeRating([])).toBeUndefined();
  });
});

describe('gameDetails', () => {
  it('asks IGDB once, then answers from its own copy', async () => {
    const query = jest.fn(async () => [ROW]);
    await expect(handleGameDetails({ igdbGameId: 1877 }, { db, igdb: { query } })).resolves.toEqual(
      RESULT,
    );
    await expect(handleGameDetails({ igdbGameId: 1877 }, { db, igdb: { query } })).resolves.toEqual(
      RESULT,
    );
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('asks again after half a year, and keeps the old copy when IGDB is down', async () => {
    const query = jest.fn(async () => [ROW] as unknown[]);
    await handleGameDetails({ igdbGameId: 1877 }, { db, igdb: { query } });
    const now = () => Date.now() + GAME_DETAILS_MAX_AGE_MS + 1000;
    query.mockRejectedValueOnce(new Error('down'));
    await expect(
      handleGameDetails({ igdbGameId: 1877 }, { db, igdb: { query }, now }),
    ).resolves.toEqual(RESULT);
    query.mockResolvedValueOnce([]);
    await expect(
      handleGameDetails({ igdbGameId: 1877 }, { db, igdb: { query }, now }),
    ).resolves.toEqual({});
    expect(query).toHaveBeenCalledTimes(3);
  });

  it('refuses bad input and games outside the catalog, without asking IGDB', async () => {
    const query = jest.fn();
    await expect(
      handleGameDetails({ igdbGameId: 'x' }, { db, igdb: { query } }),
    ).rejects.toMatchObject({
      code: 'invalid-argument',
    });
    await expect(
      handleGameDetails({ igdbGameId: 5 }, { db, igdb: { query } }),
    ).rejects.toMatchObject({
      code: 'not-found',
    });
    await expect(handleGameDetails({ igdbGameId: 1877 }, { db, igdb: null })).rejects.toMatchObject(
      {
        code: 'unavailable',
      },
    );
    expect(query).not.toHaveBeenCalled();
  });
});
