import type { ListingDoc } from './schemas';
import {
  bySimilarity,
  closeTitles,
  dealt,
  listingFilters,
  listingRecordSchema,
  MAX_EXCLUDED_USERS,
  meantGame,
  rankGames,
  sortListings,
  titlesContaining,
  toListingRecord,
  type ListingRecord,
  type ListingSort,
} from './search';

const at = (ms: number) => ({ toMillis: () => ms });

const LISTING: ListingDoc = {
  userId: 'u1',
  igdbGameId: 119133,
  platform: 'ps5',
  gameTitle: 'Elden Ring',
  genres: ['rpg'],
  coverImageId: 'co4jni',
  condition: 'like_new',
  hasCase: true,
  notes: 'Exact street must never leak',
  isForTrade: true,
  isForSale: true,
  swapFor: [],
  openToOffers: true,
  askingPriceAgorot: 15000,
  photoPaths: ['listings/l1/0.jpg'],
  hasPhotos: true,
  status: 'active',
  location: { lat: 32.08, lng: 34.78, geohash: 'sv8wr', areaName: 'Tel Aviv', cityId: '5000' },
  createdAt: at(1_700_000_000_000),
  updatedAt: at(1_700_000_000_000),
};

describe('toListingRecord', () => {
  it('indexes an active listing at area level with what search filters and ranks on', () => {
    const record = toListingRecord('l1', LISTING);
    expect(record).toEqual({
      objectID: 'l1',
      userId: 'u1',
      igdbGameId: 119133,
      gameTitle: 'Elden Ring',
      platform: 'ps5',
      coverImageId: 'co4jni',
      genres: ['rpg'],
      condition: 'like_new',
      isForTrade: true,
      isForSale: true,
      askingPriceAgorot: 15000,
      hasPhotos: true,
      photoPath: 'listings/l1/0.jpg',
      areaName: 'Tel Aviv',
      cityId: '5000',
      _geoloc: { lat: 32.08, lng: 34.78 },
      createdAtMs: 1_700_000_000_000,
    });
    expect(listingRecordSchema.safeParse(record).success).toBe(true);
  });

  it('lists all photos when there is more than one', () => {
    const photoPaths = ['listings/l1/0.jpg', 'listings/l1/1.jpg'];
    expect(toListingRecord('l1', { ...LISTING, photoPaths })).toMatchObject({
      photoPath: photoPaths[0],
      photoPaths,
    });
  });

  it('keeps every other status out of search', () => {
    for (const status of ['draft', 'paused', 'reserved', 'traded', 'sold', 'removed'] as const) {
      expect(toListingRecord('l1', { ...LISTING, status })).toBeNull();
    }
  });

  it('leaves out optional fields that are not set', () => {
    const record = toListingRecord('l1', {
      ...LISTING,
      coverImageId: undefined,
      askingPriceAgorot: undefined,
      isForSale: false,
      location: { lat: 32, lng: 34.8, geohash: 'sv8', areaName: 'Holon' },
    });
    expect(record).not.toHaveProperty('coverImageId');
    expect(record).not.toHaveProperty('askingPriceAgorot');
    expect(record).not.toHaveProperty('cityId');
  });
});

describe('rankGames', () => {
  const rank = (query: string, ...titles: string[]) =>
    rankGames(
      titles.map((title) => ({ title })),
      query,
    ).map((g) => g.title);

  it('puts the exact title first, ignoring accents and punctuation, and editions last', () => {
    expect(
      rank('god of war ragnarok', 'God of War Ragnarök: Launch Edition', 'God of War Ragnarök'),
    ).toEqual(['God of War Ragnarök', 'God of War Ragnarök: Launch Edition']);
    expect(rank('zelda', 'Zelda B', 'Zelda - Collector’s Edition', 'Zelda A')).toEqual([
      'Zelda B',
      'Zelda A',
      'Zelda - Collector’s Edition',
    ]);
  });

  it('keeps the order when an edition is what was typed', () => {
    expect(rank('elden deluxe edition', 'Elden X', 'Elden Deluxe Edition II')).toEqual([
      'Elden X',
      'Elden Deluxe Edition II',
    ]);
  });
});

describe('listingFilters', () => {
  it('keeps to one person’s listings, sales too', () => {
    expect(listingFilters({ userIds: ['u1'] })).toBe('userId:"u1"');
  });

  it('is empty with no filters', () => {
    expect(listingFilters({})).toBe('');
  });

  it('combines platform, trade/sale and conditions', () => {
    expect(
      listingFilters({ platforms: ['switch'], mode: 'trade', conditions: ['new_sealed'] }),
    ).toBe('platform:switch AND isForTrade:true AND condition:new_sealed');
    expect(listingFilters({ mode: 'sale', conditions: ['like_new', 'good'] })).toBe(
      'isForSale:true AND (condition:like_new OR condition:good)',
    );
  });

  it('finds everything that plays on a console', () => {
    expect(listingFilters({ playableOn: ['ps5'], mode: 'trade' })).toBe(
      '(platform:ps5 OR playsOn:ps5) AND isForTrade:true',
    );
  });

  it('filters by genre and by a set of games', () => {
    expect(listingFilters({ genres: ['rpg'], gameIds: [1, 2] })).toBe(
      'genres:rpg AND (igdbGameId:1 OR igdbGameId:2)',
    );
    expect(listingFilters({ platforms: ['ps5', 'switch'], genres: ['rpg', 'puzzle'] })).toBe(
      '(platform:ps5 OR platform:switch) AND (genres:rpg OR genres:puzzle)',
    );
    expect(listingFilters({ gameIds: [7] })).toBe('igdbGameId:7');
    expect(listingFilters({ gameIds: [] })).toBe('');
  });

  it('makes a price range match only listings for sale, open-ended on either side', () => {
    expect(listingFilters({ minPriceAgorot: 5000 })).toBe(
      `isForSale:true AND askingPriceAgorot:5000 TO ${Number.MAX_SAFE_INTEGER}`,
    );
    expect(listingFilters({ mode: 'sale', maxPriceAgorot: 20000 })).toBe(
      'isForSale:true AND askingPriceAgorot:0 TO 20000',
    );
  });

  it('limits to recently listed', () => {
    expect(listingFilters({ listedAfterMs: 1_700_000_000_000.5, excludeUserIds: ['me'] })).toBe(
      'createdAtMs > 1700000000000 AND NOT userId:"me"',
    );
  });

  it('excludes users by quoted ID, capped', () => {
    expect(listingFilters({ excludeUserIds: ['me', 'bad"id'] })).toBe(
      'NOT userId:"me" AND NOT userId:"badid"',
    );
    const many = Array.from({ length: MAX_EXCLUDED_USERS + 5 }, (_, i) => `u${i}`);
    expect(listingFilters({ excludeUserIds: many }).split(' AND ')).toHaveLength(
      MAX_EXCLUDED_USERS,
    );
  });
});

describe('sortListings', () => {
  const hit = (objectID: string, createdAtMs: number, askingPriceAgorot?: number) =>
    ({ objectID, createdAtMs, askingPriceAgorot }) as unknown as ListingRecord;
  const hits = [hit('a', 1, 500), hit('b', 3), hit('c', 2, 100)];
  const ids = (sort: ListingSort) => sortListings(hits, sort).map((h) => h.objectID);

  it('keeps the search order, or goes by newest or cheapest with no price last', () => {
    expect(ids('near')).toEqual(['a', 'b', 'c']);
    expect(ids('new')).toEqual(['b', 'c', 'a']);
    expect(ids('price')).toEqual(['c', 'a', 'b']);
  });
});

describe('meantGame', () => {
  const meant = (query: string, ...titles: string[]) =>
    meantGame(
      titles.map((title) => ({ title })),
      query,
    )?.title;

  it('takes the only game that fits, with its editions, another name or a typo', () => {
    const khazan = 'The First Berserker: Khazan';
    expect(meant('khazan', khazan, 'Ninja Kazan', `${khazan} - Deluxe Edition`)).toBe(khazan);
    expect(meant('zelda totk', 'Tears of the Kingdom')).toBe('Tears of the Kingdom');
    expect(meant('eldan ring', 'Elden Ring')).toBe('Elden Ring');
  });

  it('takes the exact title among others', () => {
    expect(meant('elden ring', 'Elden Ring', 'Elden Ring Nightreign')).toBe('Elden Ring');
    expect(meant('fifa 23', 'FIFA 23', 'Women FIFA 23')).toBe('FIFA 23');
  });

  it('takes none when several games fit', () => {
    expect(meant('rio', 'Riot: Civil Unrest', 'Rocket Riot')).toBeUndefined();
    expect(meant('mario', 'Mario Party', 'Mario Kart 8')).toBeUndefined();
    expect(meant('rio')).toBeUndefined();
  });
});

describe('titlesContaining', () => {
  it('finds text inside words, all words of it', () => {
    const titles = ['Mario Kart 8 Deluxe', 'Super Mario Odyssey', 'Elden Ring'];
    expect(titlesContaining(titles, 'Rio')).toEqual(titles.slice(0, 2));
    expect(titlesContaining(titles, 'rio kart')).toEqual(titles.slice(0, 1));
    expect(titlesContaining(titles, ' - ')).toEqual([]);
  });
});

describe('closeTitles', () => {
  it('forgives typos and extra words, closest first', () => {
    const titles = ['Ring Fit Adventure', 'Elden Ring', 'Elden Rung Disc'];
    expect(closeTitles(titles, 'elden rong disc')).toEqual(['Elden Rung Disc', 'Elden Ring']);
    expect(closeTitles(['Riot: Civil Unrest', 'Zelda'], 'rio')).toEqual(['Riot: Civil Unrest']);
  });

  it('suggests nothing when only a small part fits', () => {
    expect(closeTitles(['The Sims', 'FIFA 25'], 'the last of us')).toEqual([]);
    // Only a typo of one word in two.
    expect(closeTitles(['Ring Fit Adventure'], 'elden rong')).toEqual([]);
    expect(closeTitles(['Elden Ring'], '')).toEqual([]);
  });
});

describe('bySimilarity', () => {
  const hit = (objectID: string, platform: string, genres: string[]) =>
    ({ objectID, platform, genres }) as unknown as ListingRecord;
  const order = (page: number) =>
    bySimilarity(
      [
        hit('a', 'ps5', []),
        hit('b', 'switch', ['rpg']),
        hit('c', 'switch', []),
        hit('d', 'ps5', ['rpg']),
      ],
      { genres: ['rpg'], platforms: ['switch'] },
      page,
    ).map((h) => h.objectID);

  it('puts the same genre first, then the same console, then the nearest', () => {
    expect(order(10)).toEqual(['b', 'd', 'c', 'a']);
  });

  it('never moves an earlier page when another loads', () => {
    expect(order(2)).toEqual(['b', 'a', 'd', 'c']);
  });
});

describe('dealt', () => {
  const ids = Array.from({ length: 20 }, (_, i) => `L${i}`);
  const self = (id: string) => id;
  const known = new Set(ids);

  it('moves nothing without a deal', () => {
    expect(dealt(ids, null, self)).toEqual(ids);
  });

  it('is another order each time, with all of them, and the same for the same deal', () => {
    const first = dealt(ids, { seed: 1, seen: new Set(), known }, self);
    const second = dealt(ids, { seed: 2, seen: new Set(), known }, self);
    expect(first).not.toEqual(ids);
    expect(second).not.toEqual(first);
    expect([...first].sort()).toEqual([...ids].sort());
    expect(dealt(ids, { seed: 1, seen: new Set(), known }, self)).toEqual(first);
  });

  it('puts new ones first and the ones just seen last', () => {
    const seen = new Set(ids.slice(0, 10));
    const order = dealt([...ids, 'new'], { seed: 3, seen, known }, self);
    expect(order[0]).toBe('new');
    expect(order.slice(1, 11).some((id) => seen.has(id))).toBe(false);
  });

  it('keeps groups in order, and pages where they are', () => {
    const number = (id: string) => Number(id.slice(1));
    const order = dealt(ids, { seed: 4, seen: new Set(), known }, self, {
      page: 10,
      group: (id) => number(id) % 2,
    });
    expect(order.slice(0, 10).every((id) => number(id) < 10)).toBe(true);
    expect(order.slice(0, 5).every((id) => number(id) % 2 === 0)).toBe(true);
  });
});
