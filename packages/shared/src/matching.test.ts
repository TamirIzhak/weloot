import { computeMatch, matchScore, wantsListing, type MatchListing } from './matching';

const TEL_AVIV = { lat: 32.08, lng: 34.78 };
const HAIFA = { lat: 32.79, lng: 34.99 };

const listing = (id: string, igdbGameId: number, overrides: Partial<MatchListing> = {}) => ({
  id,
  igdbGameId,
  platform: 'ps5' as const,
  hasPhotos: false,
  isForTrade: true,
  ...TEL_AVIV,
  ...overrides,
});

const ELDEN = 119133;
const ZELDA = 119388;
const FIFA = 252476;

describe('wantsListing', () => {
  it('matches the same game on the wanted console, or on any console', () => {
    expect(wantsListing({ igdbGameId: ELDEN, platform: 'ps5' }, listing('l', ELDEN))).toBe(true);
    expect(wantsListing({ igdbGameId: ELDEN }, listing('l', ELDEN, { platform: 'ps4' }))).toBe(
      true,
    );
    expect(wantsListing({ igdbGameId: ELDEN, platform: 'ps4' }, listing('l', ELDEN))).toBe(false);
    expect(wantsListing({ igdbGameId: ZELDA }, listing('l', ELDEN))).toBe(false);
  });

  it('takes an older console’s copy that plays on the wanted one', () => {
    const ps4 = listing('l', ELDEN, { platform: 'ps4' });
    expect(wantsListing({ igdbGameId: ELDEN, platform: 'ps5' }, ps4)).toBe(true);
    expect(
      wantsListing(
        { igdbGameId: ELDEN, platform: 'ps5' },
        { ...ps4, gameTitle: 'Robinson: The Journey' },
      ),
    ).toBe(false);
  });
});

describe('computeMatch', () => {
  it('is nothing when neither has what the other wants', () => {
    expect(
      computeMatch({
        aWants: [{ igdbGameId: ZELDA }],
        bWants: [],
        aListings: [],
        bListings: [listing('b1', ELDEN)],
      }),
    ).toEqual({ forA: null, forB: null });
  });

  it('is one-way when B has what A wants: for B, only that A wants it', () => {
    const { forA, forB } = computeMatch({
      aWants: [{ igdbGameId: ELDEN, platform: 'ps5' }],
      bWants: [],
      aListings: [],
      bListings: [listing('b1', ELDEN), listing('b2', FIFA)],
    });
    expect(forA).toMatchObject({ theirListingIds: ['b1'], myListingIds: [], perfect: false });
    // A has no active listing, so there's no place to measure from.
    expect(forA).not.toHaveProperty('distanceKm');
    expect(forA?.swap).toBe(false);
    expect(forB).toMatchObject({
      theirListingIds: [],
      myListingIds: ['b1'],
      perfect: false,
      swap: true,
    });
    // After everything B asked for.
    expect(forB?.score).toBeLessThan(-100);
  });

  it('is perfect when both have something the other wants (same console), for both', () => {
    const { forA, forB } = computeMatch({
      aWants: [{ igdbGameId: ELDEN, platform: 'ps5' }],
      bWants: [{ igdbGameId: ZELDA }],
      aListings: [listing('a1', ZELDA, { platform: 'switch', ...HAIFA })],
      bListings: [listing('b1', ELDEN)],
    });
    expect(forA).toMatchObject({ theirListingIds: ['b1'], myListingIds: ['a1'], perfect: true });
    expect(forB).toMatchObject({ theirListingIds: ['a1'], myListingIds: ['b1'], perfect: true });
    expect(forA?.distanceKm).toBeGreaterThan(70);
    expect(forA?.distanceKm).toBe(forB?.distanceKm);
  });

  it('is not perfect when the console is wrong', () => {
    const { forA, forB } = computeMatch({
      aWants: [{ igdbGameId: ELDEN, platform: 'ps4' }],
      bWants: [{ igdbGameId: ZELDA }],
      aListings: [listing('a1', ZELDA, { platform: 'switch' })],
      bListings: [listing('b1', ELDEN)],
    });
    expect(forA).toMatchObject({ perfect: false, theirListingIds: [], myListingIds: ['a1'] });
    expect(forB).toMatchObject({ perfect: false, theirListingIds: ['a1'] });
  });

  it('falls back to one-way when the other side’s listing goes (paused, reserved, closed)', () => {
    // Callers pass active listings only: a paused one is simply missing.
    const { forA, forB } = computeMatch({
      aWants: [{ igdbGameId: ELDEN }],
      bWants: [{ igdbGameId: ZELDA }],
      aListings: [],
      bListings: [listing('b1', ELDEN)],
    });
    expect(forA).toMatchObject({ perfect: false });
    expect(forB).toMatchObject({ perfect: false, theirListingIds: [] });
  });

  it('measures a one-way match from the closest listing the viewer has, even an unrelated one', () => {
    const { forA } = computeMatch({
      aWants: [{ igdbGameId: ELDEN }],
      bWants: [],
      aListings: [listing('a1', FIFA, HAIFA), listing('a2', FIFA, TEL_AVIV)],
      bListings: [listing('b1', ELDEN, TEL_AVIV)],
    });
    expect(forA?.distanceKm).toBe(0);
  });

  it('is not perfect when either game is for sale only', () => {
    const wants = { aWants: [{ igdbGameId: ELDEN }], bWants: [{ igdbGameId: ZELDA }] };
    const mineForSale = computeMatch({
      ...wants,
      aListings: [listing('a1', ZELDA, { isForTrade: false })],
      bListings: [listing('b1', ELDEN)],
    });
    expect(mineForSale.forA).toMatchObject({ perfect: false, myListingIds: [] });
    expect(mineForSale.forB).toMatchObject({ perfect: false, theirListingIds: ['a1'] });
    const theirsForSale = computeMatch({
      ...wants,
      aListings: [listing('a1', ZELDA)],
      bListings: [listing('b1', ELDEN, { isForTrade: false })],
    });
    expect(theirsForSale.forA).toMatchObject({ perfect: false, theirListingIds: ['b1'] });
  });

  it('puts games open to trade first, since the first one is what a perfect match offers', () => {
    const { forA } = computeMatch({
      aWants: [{ igdbGameId: ELDEN }, { igdbGameId: FIFA }],
      bWants: [{ igdbGameId: ZELDA }],
      aListings: [listing('a1', ZELDA)],
      bListings: [listing('b1', ELDEN, { isForTrade: false }), listing('b2', FIFA)],
    });
    expect(forA).toMatchObject({ perfect: true, theirListingIds: ['b2', 'b1'] });
  });

  it('puts the console asked for before an older one’s copy', () => {
    const { forA } = computeMatch({
      aWants: [{ igdbGameId: ELDEN, platform: 'ps5' }],
      bWants: [],
      aListings: [],
      bListings: [listing('b1', ELDEN, { platform: 'ps4' }), listing('b2', ELDEN)],
    });
    expect(forA?.theirListingIds).toEqual(['b2', 'b1']);
  });

  it('lists every matching listing, sorted', () => {
    const { forA } = computeMatch({
      aWants: [{ igdbGameId: ELDEN }, { igdbGameId: ZELDA }],
      bWants: [],
      aListings: [],
      bListings: [listing('b2', ZELDA), listing('b1', ELDEN), listing('b3', FIFA)],
    });
    expect(forA?.theirListingIds).toEqual(['b1', 'b2']);
  });
});

describe('matchScore', () => {
  const base = { perfect: false, theirCount: 1, myCount: 0, theirPhotos: false };

  it('ranks perfect over any one-way match', () => {
    expect(matchScore({ ...base, perfect: true, myCount: 1, distanceKm: 300 })).toBeGreaterThan(
      matchScore({ ...base, theirCount: 50, theirPhotos: true }),
    );
  });

  it('puts a neighbor with one game before two games across the country', () => {
    expect(matchScore({ ...base, distanceKm: 2 })).toBeGreaterThan(
      matchScore({ ...base, theirCount: 2, theirPhotos: true, distanceKm: 280 }),
    );
  });

  it('rewards more games and photos, penalizes distance (capped)', () => {
    expect(matchScore({ ...base, theirCount: 2 })).toBeGreaterThan(matchScore(base));
    expect(matchScore({ ...base, theirPhotos: true })).toBeGreaterThan(matchScore(base));
    expect(matchScore({ ...base, distanceKm: 5 })).toBeGreaterThan(
      matchScore({ ...base, distanceKm: 40 }),
    );
    expect(matchScore({ ...base, distanceKm: 300 })).toBe(matchScore({ ...base, distanceKm: 100 }));
  });
});
