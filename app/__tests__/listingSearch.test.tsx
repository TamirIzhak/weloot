import { act, fireEvent, render as rtlRender, screen, within } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { BackHandler } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useGridDensity } from '@/features/listings/grid/density';
import { TabBarVisibilityProvider } from '@/navigation/TabBarVisibility';
import { useBrowsingLocation } from '@/features/location/browsingLocation';
import { ListingSearchScreen } from '@/features/search/ListingSearchScreen';
import { MAX_RECENT_SEARCHES, useRecentSearches } from '@/features/search/recentSearches';
import {
  activeFilters,
  EMPTY_FILTERS,
  parseShekels,
  toListingFilters,
  toTile,
} from '@/features/search/searchFilters';
import { OTHER_LISTINGS_PAGE } from '@/features/search/useOtherListings';
import {
  FILTER_COUNT_DELAY_MS,
  LISTING_SEARCH_DELAY_MS,
  LISTINGS_PER_PAGE,
  SORTED_RESULTS,
} from '@/features/search/useListingSearch';

type MarkerProps = {
  onPress: (event: { stopPropagation: () => void }) => void;
  testID: string;
  children: ReactNode;
};
const mockSearch = jest.fn();
/** What pulling the list down does; the touch itself is tested in pull.test. */
const mockPull: { current?: { load: () => Promise<unknown>; deal: () => void } } = {};
jest.mock('@/features/refresh/usePull', () => {
  const actual = jest.requireActual<typeof import('@/features/refresh/usePull')>(
    '@/features/refresh/usePull',
  );
  return {
    ...actual,
    usePull: (options: { load: () => Promise<unknown>; deal: () => void }) => {
      mockPull.current = options;
      return actual.usePull(options);
    },
  };
});
const mockLogEvent = jest.fn();
const mockPush = jest.fn();
let mockConfigured = true;
let mockAuthState: unknown = { status: 'signedOut' };
let mockSettings: unknown = { status: 'loading' };

jest.mock('@/features/search/algolia', () => ({
  isSearchConfigured: () => mockConfigured,
  searchClient: () =>
    mockConfigured ? { searchForHits: mockSearch, clearCache: async () => undefined } : null,
}));
jest.mock('@react-native-firebase/analytics', () => ({
  getAnalytics: () => ({}),
  logEvent: (...args: unknown[]) => mockLogEvent(...args),
}));
const mockToggleWant = jest.fn();
let mockWanted = new Set<string>();
let mockMarked = new Set<string>();
jest.mock('@/features/wantlist/useWantToggle', () => ({
  useWantToggle: () => ({
    isWanted: (id: number, platform?: string) => mockWanted.has(`${id}_${platform ?? 'any'}`),
    toggle: (...args: unknown[]) => mockToggleWant(...args),
    isMarked: (o: { id: string }) => mockMarked.has(o.id),
    isLastMark: () => true,
    toggleOffer: (...args: unknown[]) => mockToggleWant(...args),
  }),
}));
const mockNotifyToggle = jest.fn();
let mockNotifying = new Set<string>();
jest.mock('@/features/alerts/useNotifyMe', () => ({
  useNotifyMe: () => ({
    isOn: (id: number, platform?: string) => mockNotifying.has(`${id}_${platform ?? 'any'}`),
    toggle: (...args: unknown[]) => mockNotifyToggle(...args),
  }),
}));
let mockPartners: string[] = [];
jest.mock('@/features/search/useSwapPartners', () => ({ useSwapPartners: () => mockPartners }));
jest.mock('react-native-maps', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { Pressable, View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    PROVIDER_GOOGLE: 'google',
    default: ({ children }: { children: ReactNode }) =>
      createElement(View, { testID: 'map' }, children),
    Marker: ({ onPress, testID, children }: MarkerProps) =>
      createElement(
        Pressable,
        { testID, onPress: () => onPress({ stopPropagation: () => undefined }) },
        children,
      ),
  };
});
jest.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => mockAuthState }));
jest.mock('@/features/profile/settingsApi', () => ({ useUserSettings: () => mockSettings }));
let mockFocused = true;
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useRouter: () => ({ push: mockPush }),
    useFocusEffect: useEffect,
    useIsFocused: () => mockFocused,
  };
});
jest.mock('@/features/auth/authGate', () => ({
  useRequireAuth: () => (_reason: string, action: () => void) => action(),
}));
jest.mock('@/features/wantlist/wantlistApi', () => ({
  useWantlist: (uid?: string) => ({
    status: 'ready',
    items: uid ? [{ id: '119133_ps5', igdbGameId: 119133, gameTitle: 'Elden Ring' }] : [],
  }),
}));
const mockGameDoc = jest.fn();
jest.mock('@react-native-firebase/firestore', () => ({
  getFirestore: () => ({}),
  doc: (_db: unknown, ...segments: string[]) => segments.join('/'),
  getDoc: (path: string) => mockGameDoc(path),
}));

const SAFE_AREA = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const wrapped = (ui: ReactElement) => (
  <SafeAreaProvider initialMetrics={SAFE_AREA}>
    <TabBarVisibilityProvider>{ui}</TabBarVisibilityProvider>
  </SafeAreaProvider>
);
const render = (ui: ReactElement) => rtlRender(wrapped(ui));

const RECORD = {
  objectID: 'l1',
  userId: 'u2',
  igdbGameId: 119133,
  gameTitle: 'Elden Ring',
  platform: 'ps5',
  coverImageId: 'co4jni',
  condition: 'like_new',
  isForTrade: true,
  isForSale: true,
  askingPriceAgorot: 15000,
  hasPhotos: true,
  areaName: 'Tel Aviv-Yafo',
  cityId: '5000',
  _geoloc: { lat: 32.08, lng: 34.78 },
  createdAtMs: 1_700_000_000_000,
};
const HAIFA = { source: 'city' as const, lat: 32.79, lng: 34.99, cityId: '4000' };

const page = (records: unknown[], extra: Record<string, unknown> = {}) => ({
  results: [{ hits: records, nbHits: records.length, nbPages: 1, ...extra }],
});
const facets = (counts: Record<string, number>) => ({
  results: [{ hits: [], facets: { gameTitle: counts } }],
});
/** Listings on screen, in order. */
const tileIds = () =>
  screen
    .getAllByTestId(/^listing-tile-/)
    .map((tile) => String(tile.props.testID).replace('listing-tile-', ''));
/** The search's own queries (not the popular-games or suggestion ones, which have no page). */
const listingRequests = () =>
  mockSearch.mock.calls
    .map(([arg]) => (arg as { requests: Record<string, unknown>[] }).requests[0]!)
    .filter((request) => request.indexName === 'listings' && request.page !== undefined);

async function settle() {
  await act(async () => {
    jest.advanceTimersByTime(LISTING_SEARCH_DELAY_MS);
  });
}

async function type(text: string) {
  await fireEvent.changeText(screen.getByTestId('search-input'), text);
  await settle();
}

beforeEach(() => {
  jest.clearAllMocks();
  mockWanted = new Set();
  mockMarked = new Set();
  mockNotifying = new Set();
  jest.useFakeTimers();
  mockConfigured = true;
  mockAuthState = { status: 'signedOut' };
  mockSettings = { status: 'loading' };
  useBrowsingLocation.setState({ location: null });
  useRecentSearches.setState({ queries: [] });
  useGridDensity.setState({ density: 2, anchors: {} });
  mockSearch.mockImplementation(async ({ requests }: { requests: { hitsPerPage: number }[] }) =>
    requests[0]!.hitsPerPage === 0 ? facets({}) : page([RECORD]),
  );
  mockGameDoc.mockResolvedValue({ data: () => ({ similarGameIds: [] }) });
});

afterEach(() => {
  jest.useRealTimers();
});

describe('search filters', () => {
  it('reads prices as whole shekels and ignores anything else', () => {
    expect(parseShekels('')).toBeUndefined();
    expect(parseShekels('150')).toBe(150);
    expect(parseShekels('1,000')).toBe(1000);
  });

  it('lists the filters that are set, each with a way to take it off', () => {
    expect(activeFilters({ ...EMPTY_FILTERS, sort: 'new' })).toEqual([]);
    const state = {
      ...EMPTY_FILTERS,
      platforms: ['ps5' as const, 'switch' as const],
      minCondition: 'good' as const,
      maxShekels: 200,
      radiusKm: null,
    };
    const filters = activeFilters(state);
    expect(filters.map((f) => f.key)).toEqual(['platforms', 'radius', 'price', 'condition']);
    expect(filters[0]?.cleared).toEqual({ ...state, platforms: [] });
  });

  it('turns the choices into index filters: any of several, this condition or better', () => {
    expect(
      toListingFilters(
        {
          ...EMPTY_FILTERS,
          platforms: ['switch', 'ps5'],
          genres: ['rpg', 'puzzle'],
          minCondition: 'like_new',
          maxShekels: 150,
        },
        ['me'],
      ),
    ).toEqual({
      playableOn: ['ps5', 'switch'],
      genres: ['puzzle', 'rpg'],
      conditions: ['new_sealed', 'like_new'],
      maxPriceAgorot: 15000,
      excludeUserIds: ['me'],
    });
    expect(toListingFilters(EMPTY_FILTERS, [])).toEqual({});
    expect(
      toListingFilters({ ...EMPTY_FILTERS, platforms: ['ps5'], exactConsoles: true }, []),
    ).toEqual({ platforms: ['ps5'] });
  });

  it('filters by the want list, once per game', () => {
    expect(toListingFilters({ ...EMPTY_FILTERS, wanted: true }, [], [9, 3, 9])).toEqual({
      gameIds: [3, 9],
    });
  });

  it('shows a hit with its area in the reader’s language and the distance', () => {
    const tile = toTile(RECORD as never, HAIFA, 'en');
    expect(tile).toMatchObject({ id: 'l1', gameTitle: 'Elden Ring', hasPhotos: true });
    expect(tile.distanceKm).toBeGreaterThan(70);
    expect(tile.distanceKm).toBeLessThan(100);
    expect(toTile(RECORD as never, null, 'en')).not.toHaveProperty('distanceKm');
  });
});

describe('recent searches', () => {
  it('keeps the newest first, without case duplicates, capped', () => {
    const { add } = useRecentSearches.getState();
    add('zelda');
    add('  Elden   ring ');
    add('Zelda');
    add('x');
    expect(useRecentSearches.getState().queries).toEqual(['Zelda', 'Elden ring']);
    for (let i = 0; i < MAX_RECENT_SEARCHES + 3; i++) add(`game ${i}`);
    expect(useRecentSearches.getState().queries).toHaveLength(MAX_RECENT_SEARCHES);
  });
});

/** One finger on a bar that starts 20 points into the page. */
async function drag(bar: Parameters<typeof fireEvent>[0], from: number, to: number) {
  const touch = (x: number) => ({ nativeEvent: { locationX: x, pageX: x + 20 } });
  await fireEvent(bar, 'responderGrant', touch(from));
  await fireEvent(bar, 'responderMove', touch(to));
  await fireEvent(bar, 'responderRelease', touch(to));
}

describe('Search tab', () => {
  it('opens on what is listed, under the last searches', async () => {
    useRecentSearches.setState({ queries: ['Mario Kart'] });
    await render(<ListingSearchScreen />);
    await settle();
    expect(screen.getByTestId('listing-tile-l1')).toBeTruthy();
    expect(listingRequests()).toEqual([
      { indexName: 'listings', query: '', page: 0, hitsPerPage: LISTINGS_PER_PAGE },
    ]);
    // Nobody searched for anything.
    expect(mockLogEvent).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('recent-Mario Kart'));
    await settle();
    expect(listingRequests().at(-1)).toMatchObject({ indexName: 'listings', query: 'Mario Kart' });
    expect(screen.queryByTestId('search-recent')).toBeNull();
  });

  it('is ready before it is opened, and searches only then', async () => {
    mockFocused = false;
    const view = await render(<ListingSearchScreen />);
    await settle();
    expect(screen.getByTestId('search-input')).toBeTruthy();
    expect(screen.getByTestId('search-loading')).toBeTruthy();
    expect(mockSearch).not.toHaveBeenCalled();
    mockFocused = true;
    await view.rerender(wrapped(<ListingSearchScreen />));
    await settle();
    expect(mockSearch).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('search-results')).toBeTruthy();
  });

  it('searches as you type, in the grid, and logs the search without its text', async () => {
    await render(<ListingSearchScreen />);
    await type('elden');
    expect(listingRequests()).toEqual([
      { indexName: 'listings', query: 'elden', page: 0, hitsPerPage: LISTINGS_PER_PAGE },
    ]);
    expect(screen.getByTestId('listing-tile-l1')).toBeTruthy();
    expect(screen.getByText('1 game')).toBeTruthy();
    expect(mockLogEvent).toHaveBeenCalledWith({}, 'search_performed', {
      has_query: true,
      filtered: false,
      results: 1,
    });
  });

  it('opens a result, and toggles it on the want list from its heart', async () => {
    mockMarked = new Set(['l1']);
    await render(<ListingSearchScreen />);
    await type('elden');
    expect(screen.getByLabelText('Remove Elden Ring from Wanted')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('want-l1'));
    expect(mockToggleWant).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'l1', igdbGameId: 119133, platform: 'ps5' }),
    );
    await fireEvent.press(screen.getByTestId('listing-tile-l1'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/listings/[id]', params: { id: 'l1' } });
  });

  it('never shows your own or blocked users’ listings, not even while settings load', async () => {
    mockAuthState = { status: 'signedIn', user: { uid: 'me' } };
    const { rerender } = await render(<ListingSearchScreen />);
    await type('zelda');
    expect(listingRequests()).toHaveLength(0);
    expect(screen.getByTestId('search-loading')).toBeTruthy();
    mockSettings = {
      status: 'ready',
      settings: { blockedUserIds: ['troll'], searchRadiusKm: 10 },
    };
    await rerender(wrapped(<ListingSearchScreen />));
    await settle();
    expect(listingRequests()).toHaveLength(1);
    expect(listingRequests().at(-1)).toMatchObject({
      filters: 'NOT userId:"me" AND NOT userId:"troll"',
    });
  });

  it('limits to the search radius around the browsing location, and filters can widen it', async () => {
    useBrowsingLocation.setState({ location: HAIFA });
    mockAuthState = { status: 'signedIn', user: { uid: 'me' } };
    mockSettings = { status: 'ready', settings: { blockedUserIds: [], searchRadiusKm: 10 } };
    await render(<ListingSearchScreen />);
    await type('zelda');
    expect(listingRequests().at(-1)).toMatchObject({
      aroundLatLng: '32.79, 34.99',
      aroundRadius: 10_000,
    });
    // ~80 km from Haifa to Tel Aviv
    expect(
      screen.getByLabelText(/Elden Ring, PS5, Like new, Trade · ₪150, Real photos, Tel Aviv/),
    ).toBeTruthy();

    await fireEvent.press(screen.getByTestId('search-filters-toggle'));
    // Drag from the start of the bar to its end: anywhere.
    const slider = screen.getByTestId('filter-distance');
    await fireEvent(slider, 'layout', { nativeEvent: { layout: { width: 300 } } });
    await drag(slider, 0, 300);
    await fireEvent.press(screen.getByTestId('filter-platform-switch'));
    await fireEvent.press(screen.getByTestId('filter-condition-new_sealed'));
    // The fourth of six stops: up to ₪200.
    const price = screen.getByTestId('filter-price');
    await fireEvent(price, 'layout', { nativeEvent: { layout: { width: 300 } } });
    await drag(price, 290, 190);
    expect(screen.getByTestId('filter-price-value').props.children).toBe('Up to ₪200');
    await fireEvent.press(screen.getByTestId('filters-done'));
    expect(screen.getByTestId('filter-count')).toHaveTextContent('4');
    await settle();
    const last = listingRequests().at(-1)!;
    expect(last).not.toHaveProperty('aroundRadius');
    expect(last).toMatchObject({
      aroundLatLng: '32.79, 34.99',
      filters:
        'platform:switch AND isForSale:true AND askingPriceAgorot:0 TO 20000 AND condition:new_sealed AND NOT userId:"me"',
    });
  });

  it('browses everything with filters alone, no text needed', async () => {
    await render(<ListingSearchScreen />);
    await fireEvent.press(screen.getByTestId('search-filters-toggle'));
    await fireEvent.press(screen.getByTestId('filter-mode-trade'));
    await fireEvent.press(screen.getByTestId('filters-done'));
    await settle();
    expect(listingRequests().at(-1)).toMatchObject({ query: '', filters: 'isForTrade:true' });
  });

  it('offers what can be swapped for my game only when someone wants one, and only with photos', async () => {
    mockAuthState = { status: 'signedIn', user: { uid: 'me' } };
    mockSettings = { status: 'ready', settings: { blockedUserIds: [], searchRadiusKm: 10 } };
    const view = await render(<ListingSearchScreen />);
    await fireEvent.press(screen.getByTestId('search-filters-toggle'));
    expect(screen.queryByTestId('filter-swappable')).toBeNull();
    await view.unmount();

    mockPartners = ['bob', 'dana'];
    await render(<ListingSearchScreen />);
    await fireEvent.press(screen.getByTestId('search-filters-toggle'));
    await fireEvent.press(screen.getByTestId('filter-swappable'));
    await fireEvent.press(screen.getByTestId('filter-photos'));
    await fireEvent.press(screen.getByTestId('filters-done'));
    await settle();
    expect(listingRequests().at(-1)).toMatchObject({
      filters:
        '(userId:"bob" OR userId:"dana") AND hasPhotos:true AND isForTrade:true AND NOT userId:"me"',
    });
    mockPartners = [];
  });

  it('includes PS4 games that work on PS5, each with its own console, unless switched off', async () => {
    mockSearch.mockResolvedValue(page([{ ...RECORD, platform: 'ps4', playsOn: ['ps5'] }]));
    await render(<ListingSearchScreen />);
    await fireEvent.press(screen.getByTestId('search-filters-toggle'));
    expect(screen.queryByTestId('filter-older')).toBeNull();
    await fireEvent.press(screen.getByTestId('filter-platform-ps5'));
    await fireEvent.press(screen.getByTestId('filters-done'));
    await settle();
    expect(listingRequests().at(-1)).toMatchObject({
      filters: expect.stringContaining('(platform:ps5 OR playsOn:ps5)'),
    });
    expect(screen.getByLabelText(/PS4/)).toBeTruthy();
    expect(screen.queryByLabelText(/Works on/)).toBeNull();

    await fireEvent.press(screen.getByTestId('search-filters-toggle'));
    await fireEvent(screen.getByTestId('filter-older'), 'valueChange', false);
    await fireEvent.press(screen.getByTestId('filters-done'));
    await settle();
    expect(listingRequests().at(-1)?.filters).toMatch(/^platform:ps5( |$)/);
  });

  it('sorts by price in one search, for sale only', async () => {
    mockSearch.mockResolvedValue(
      page([
        { ...RECORD, objectID: 'dear', gameTitle: 'Dear', askingPriceAgorot: 20000 },
        { ...RECORD, objectID: 'cheap', gameTitle: 'Cheap', askingPriceAgorot: 5000 },
      ]),
    );
    await render(<ListingSearchScreen />);
    await settle();
    await fireEvent.press(screen.getByTestId('search-sort'));
    await fireEvent.press(screen.getByTestId('filter-sort-price'));
    await settle();
    expect(listingRequests()).toHaveLength(2);
    expect(listingRequests()[1]).toMatchObject({
      hitsPerPage: SORTED_RESULTS,
      filters: expect.stringContaining('isForSale:true'),
    });
    const tiles = screen.getAllByTestId(/^listing-tile-/).map((t) => t.props.testID as string);
    expect(tiles).toEqual(['listing-tile-cheap', 'listing-tile-dear']);
  });

  it('says how many games match, in the same search as the results, and takes filters off', async () => {
    mockSearch.mockResolvedValue(page([RECORD], { nbHits: 9 }));
    await render(<ListingSearchScreen />);
    await fireEvent.press(screen.getByTestId('search-filters-toggle'));
    // Nothing chosen: nothing searched.
    expect(screen.getByText('Show results')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('filter-platform-ps5'));
    await fireEvent.press(screen.getByTestId('filter-platform-switch'));
    await act(async () => {
      jest.advanceTimersByTime(FILTER_COUNT_DELAY_MS);
    });
    expect(screen.getByText('Show 9 games')).toBeTruthy();
    expect(mockLogEvent).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('filters-done'));
    await settle();
    expect(listingRequests()).toHaveLength(1);
    expect(listingRequests()[0]).toMatchObject({
      filters: '(platform:ps5 OR playsOn:ps5 OR platform:switch)',
    });
    expect(mockLogEvent).toHaveBeenCalledTimes(1);
    expect(screen.getByText('9 games')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Remove filter: PS5, Switch'));
    expect(screen.queryByTestId('active-filters')).toBeNull();
  });

  it('shows every result on a map: a tap shows its card, and the card opens its page', async () => {
    const haifa = {
      ...RECORD,
      objectID: 'h1',
      gameTitle: 'Halo',
      _geoloc: { lat: 32.79, lng: 34.99 },
    };
    mockSearch.mockResolvedValue(
      page([
        RECORD,
        { ...RECORD, objectID: 'l2', gameTitle: 'Zelda', coverImageId: 'co1zelda' },
        haifa,
      ]),
    );
    await render(<ListingSearchScreen />);
    await settle();
    await fireEvent.press(screen.getByTestId('search-map-toggle'));
    await settle();
    expect(listingRequests().at(-1)).toMatchObject({ hitsPerPage: SORTED_RESULTS });
    // Each has a marker of its own, also two in the same area.
    expect(screen.getAllByTestId(/^map-game-/)).toHaveLength(3);
    expect(screen.queryByTestId('map-card')).toBeNull();
    // A tap shows the card over the map, and a tap on the card opens the page.
    await fireEvent.press(screen.getByTestId('map-game-h1'));
    expect(mockPush).not.toHaveBeenCalled();
    expect(within(screen.getByTestId('map-card')).getByText('Halo')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('map-game-l2'));
    await fireEvent.press(screen.getByTestId('listing-tile-l2'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/listings/[id]', params: { id: 'l2' } });
    // To the list and back: the map is where it was, with the same card.
    await fireEvent.press(screen.getByTestId('search-list-toggle'));
    await settle();
    expect(screen.getByTestId('search-results')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('search-map-toggle'));
    await settle();
    expect(within(screen.getByTestId('map-card')).getByText('Zelda')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('map'), {});
    expect(screen.queryByTestId('map-card')).toBeNull();
  });

  it('closes the map with the back button, not the search', async () => {
    const add = jest.spyOn(BackHandler, 'addEventListener');
    mockSearch.mockResolvedValue(page([RECORD]));
    await render(<ListingSearchScreen />);
    await type('elden');
    expect(add).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('search-map-toggle'));
    await settle();
    const back = add.mock.calls.at(-1)![1];
    await act(async () => {
      expect((back as () => boolean)()).toBe(true);
    });
    await settle();
    expect(screen.getByTestId('search-results')).toBeTruthy();
    add.mockRestore();
  });

  it('goes on below the results with other listings, marked as such, in one extra search', async () => {
    const other = (objectID: string, extra: object = {}) => ({
      ...RECORD,
      objectID,
      gameTitle: `Other ${objectID}`,
      ...extra,
    });
    mockSearch.mockImplementation(async ({ requests }: { requests: { hitsPerPage: number }[] }) =>
      requests[0]!.hitsPerPage === OTHER_LISTINGS_PAGE
        ? page([RECORD, other('far'), other('alike', { genres: ['rpg'] })])
        : requests[0]!.hitsPerPage === 0
          ? facets({})
          : page([{ ...RECORD, genres: ['rpg'] }]),
    );
    const extra = () =>
      listingRequests().filter((request) => request.hitsPerPage === OTHER_LISTINGS_PAGE);
    await render(<ListingSearchScreen />);
    await type('elden');
    expect(extra()).toHaveLength(0);
    await act(async () => screen.getByTestId('search-results').props.onEndReached());
    await settle();
    expect(screen.getByText('More games to swap')).toBeTruthy();
    // What was found stays first and shows once; then what's like it.
    expect(tileIds()).toEqual(['l1', 'alike', 'far']);
    expect(screen.getByText('1 game')).toBeTruthy();
    expect(screen.getByTestId('search-end')).toBeTruthy();
    // The next search has them already.
    await type('ring');
    await settle();
    expect(tileIds()).toEqual(['l1', 'alike', 'far']);
    expect(extra()).toHaveLength(1);
  });

  it('deals the other listings again when pulled down, and leaves what was typed as it was', async () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ ...RECORD, objectID: `o${i}` }));
    const found = ['r1', 'r2', 'r3'].map((objectID) => ({ ...RECORD, objectID }));
    mockSearch.mockImplementation(async ({ requests }: { requests: { hitsPerPage: number }[] }) =>
      page(requests[0]!.hitsPerPage === OTHER_LISTINGS_PAGE ? many : found),
    );
    await render(<ListingSearchScreen />);
    await type('elden');
    await act(async () => screen.getByTestId('search-results').props.onEndReached());
    await settle();
    const before = tileIds();
    await act(async () => {
      await mockPull.current!.load();
      mockPull.current!.deal();
    });
    const after = tileIds();
    expect(after.slice(0, 3)).toEqual(['r1', 'r2', 'r3']);
    expect(after.slice(3, 6).some((id) => before.slice(3, 9).includes(id))).toBe(false);
  });

  it('deals the results again when looking around', async () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ ...RECORD, objectID: `o${i}` }));
    mockSearch.mockResolvedValue(page(many));
    await render(<ListingSearchScreen />);
    await settle();
    const before = tileIds();
    await act(async () => mockPull.current!.deal());
    expect(tileIds()).not.toEqual(before);
    expect(
      tileIds()
        .slice(0, 4)
        .some((id) => before.slice(0, 9).includes(id)),
    ).toBe(false);
  });

  it('explores by genre and by the want list', async () => {
    mockAuthState = { status: 'signedIn', user: { uid: 'me' } };
    mockSettings = { status: 'ready', settings: { blockedUserIds: [], searchRadiusKm: 10 } };
    await render(<ListingSearchScreen />);
    await fireEvent.press(screen.getByTestId('search-filters-toggle'));
    await fireEvent.press(screen.getByTestId('filter-genres-open'));
    await fireEvent.press(screen.getByTestId('filter-genre-rpg'));
    await fireEvent.press(screen.getByTestId('genres-back'));
    await fireEvent.press(screen.getByTestId('filter-wanted'));
    await fireEvent.press(screen.getByTestId('filters-done'));
    await settle();
    expect(listingRequests().at(-1)).toMatchObject({
      query: '',
      filters: 'genres:rpg AND igdbGameId:119133 AND NOT userId:"me"',
    });
  });

  it('offers a way out when nothing matches, and logs it', async () => {
    useBrowsingLocation.setState({ location: HAIFA });
    mockSearch.mockImplementation(async ({ requests }: { requests: { hitsPerPage: number }[] }) =>
      requests[0]!.hitsPerPage === 0 ? facets({}) : page([]),
    );
    await render(<ListingSearchScreen />);
    await type('chrono trigger');
    await settle();
    expect(screen.getByText(/^No .*chrono trigger.* listed yet$/)).toBeTruthy();
    expect(mockLogEvent).toHaveBeenCalledWith({}, 'search_no_results', expect.anything());
    await fireEvent.press(screen.getByTestId('search-end-quick-match'));
    expect(mockPush).toHaveBeenCalledWith('/matches');
  });

  it('finds listed games by the middle of a word', async () => {
    mockSearch.mockImplementation(
      async ({ requests }: { requests: { facets?: string[]; filters?: string }[] }) => {
        if (requests[0]!.facets) return facets({ 'Mario Kart 8 Deluxe': 2, 'Elden Ring': 1 });
        return requests[0]!.filters?.includes('gameTitle')
          ? page([{ ...RECORD, gameTitle: 'Mario Kart 8 Deluxe' }])
          : page([]);
      },
    );
    await render(<ListingSearchScreen />);
    await type('rio');
    expect(screen.getByText('Mario Kart 8 Deluxe')).toBeTruthy();
    expect(listingRequests().at(-1)).toMatchObject({
      query: '',
      filters: 'gameTitle:"Mario Kart 8 Deluxe"',
    });
  });

  describe('when nothing matches (#48)', () => {
    const GAME = {
      objectID: '119388',
      title: 'Zelda: Tears of the Kingdom',
      slug: 'zelda-totk',
      platforms: ['switch'],
      genres: [],
    };
    type Req = {
      indexName: string;
      page?: number;
      removeWordsIfNoResults?: string;
      hitsPerPage: number;
      facets?: string[];
      filters?: string;
      aroundRadius?: number;
      query: string;
    };
    /** Answers each query of the empty-state round trips like the indexes would. */
    function answer(opts: {
      otherPlatforms?: Record<string, number>;
      similar?: unknown[];
      wider?: number;
      unfiltered?: number;
      noGame?: boolean;
      games?: string[];
      closest?: string[];
      available?: unknown[];
    }) {
      mockSearch.mockImplementation(async ({ requests }: { requests: Req[] }) => ({
        results: requests.map((r) => {
          if (r.indexName === 'games' && r.removeWordsIfNoResults)
            return {
              hits: (opts.closest ?? []).map((title, i) => ({ ...GAME, objectID: `c${i}`, title })),
            };
          if (r.indexName === 'games' && opts.games)
            return { hits: opts.games.map((title, i) => ({ ...GAME, objectID: `g${i}`, title })) };
          if (r.indexName === 'games') return { hits: opts.noGame ? [] : [GAME] };
          if (r.facets?.includes('platform'))
            return { hits: [], facets: { platform: opts.otherPlatforms ?? {} } };
          if (r.facets?.includes('gameTitle')) return { hits: [], facets: { gameTitle: {} } };
          if (r.filters?.includes('igdbGameId:1'))
            return { hits: opts.similar ?? [], nbHits: (opts.similar ?? []).length };
          if (r.hitsPerPage === 0 && r.aroundRadius !== 10_000)
            return { hits: [], nbHits: opts.wider ?? 0 };
          if (r.hitsPerPage === 0) return { hits: [], nbHits: opts.unfiltered ?? 0 };
          if (r.hitsPerPage === OTHER_LISTINGS_PAGE)
            return { hits: opts.available ?? [], nbHits: 0, nbPages: 1 };
          return { hits: [], nbHits: 0, nbPages: 0 };
        }),
      }));
    }

    beforeEach(() => {
      useBrowsingLocation.setState({ location: HAIFA });
      mockAuthState = { status: 'signedIn', user: { uid: 'me' } };
      mockSettings = { status: 'ready', settings: { blockedUserIds: [], searchRadiusKm: 10 } };
    });

    async function searchFor(text: string) {
      await render(<ListingSearchScreen />);
      await type(text);
      await act(async () => undefined);
      // The other listings below.
      await settle();
      await settle();
    }

    it('names the game and offers Notify me and the want list', async () => {
      answer({});
      await searchFor('zelda totk');
      expect(
        screen.getByText(/^No one has .*Zelda: Tears of the Kingdom.* listed yet$/),
      ).toBeTruthy();
      expect(screen.getByText('Add to Wanted')).toBeTruthy();
      await fireEvent.press(screen.getByTestId('empty-notify'));
      expect(mockNotifyToggle).toHaveBeenCalledWith({
        igdbGameId: 119388,
        gameTitle: 'Zelda: Tears of the Kingdom',
        radiusKm: 10,
        center: { lat: 32.79, lng: 34.99 },
      });
      await fireEvent.press(screen.getByTestId('empty-want'));
      expect(mockToggleWant).toHaveBeenCalledWith({
        igdbGameId: 119388,
        gameTitle: 'Zelda: Tears of the Kingdom',
      });
    });

    it('shows the same game on other consoles, and switches to one', async () => {
      answer({ otherPlatforms: { switch: 0, ps5: 3 } });
      await searchFor('zelda');
      expect(screen.getByText('PS5 · 3')).toBeTruthy();
      expect(screen.queryByText(/^Switch · /)).toBeNull();
      await fireEvent.press(screen.getByTestId('empty-platform-ps5'));
      await settle();
      expect(listingRequests().at(-1)).toMatchObject({
        filters: expect.stringContaining('platform:ps5'),
      });
    });

    it('shows similar games that are really listed', async () => {
      mockGameDoc.mockResolvedValue({ data: () => ({ similarGameIds: [1, 2] }) });
      answer({
        similar: [{ ...RECORD, objectID: 's1', igdbGameId: 1, gameTitle: 'Breath of the Wild' }],
        available: [{ ...RECORD, objectID: 'a1' }],
      });
      await searchFor('zelda');
      expect(mockGameDoc).toHaveBeenCalledWith('games/119388');
      expect(screen.getByText('More games to swap')).toBeTruthy();
      // Before the nearest ones.
      expect(tileIds()).toEqual(['s1', 'a1']);
    });

    it("doesn't guess when several games fit", async () => {
      const games = ['Riot: Civil Unrest', 'Rocket Riot'];
      answer({ games, closest: games });
      await searchFor('rio');
      expect(screen.queryByText(/^No one has/)).toBeNull();
      expect(screen.queryByTestId('empty-notify')).toBeNull();
      expect(screen.getByLabelText('Riot: Civil Unrest')).toBeTruthy();
      expect(screen.getByLabelText('Rocket Riot')).toBeTruthy();
    });

    it('suggests close titles, and searches for one', async () => {
      answer({ noGame: true, closest: ['Elden Ring', 'Elden Ring', 'Ring Fit Adventure'] });
      await searchFor('elden rong disc');
      expect(screen.getByText('Did you mean')).toBeTruthy();
      expect(screen.queryByTestId('empty-notify')).toBeNull();
      // One shared word isn't close.
      expect(screen.queryByText('Ring Fit Adventure')).toBeNull();
      await fireEvent.press(screen.getByTestId('empty-did-you-mean-Elden Ring'));
      await settle();
      expect(listingRequests().at(-1)).toMatchObject({ query: 'Elden Ring' });
    });

    it('shows whatever else is listed, nearest first', async () => {
      answer({ noGame: true, available: [{ ...RECORD, objectID: 'a1' }] });
      await searchFor('qwerty');
      expect(screen.getByText('More games to swap')).toBeTruthy();
      expect(tileIds()).toEqual(['a1']);
    });

    it('suggests games to search for when nothing is listed at all', async () => {
      answer({ noGame: true });
      await searchFor('qwerty');
      await fireEvent.press(screen.getByTestId('suggested-games-Halo Infinite'));
      await settle();
      expect(listingRequests().at(-1)).toMatchObject({ query: 'Halo Infinite' });
    });

    it('counts results with a wider radius and without filters', async () => {
      answer({ wider: 12, unfiltered: 5 });
      await render(<ListingSearchScreen />);
      await fireEvent.press(screen.getByTestId('search-filters-toggle'));
      await fireEvent.press(screen.getByTestId('filter-condition-new_sealed'));
      await fireEvent.press(screen.getByTestId('filters-done'));
      await type('zelda');
      await act(async () => undefined);
      await act(async () => undefined);
      expect(screen.getByText('Within 50 km · 12')).toBeTruthy();
      expect(screen.getByText('Without filters · 5')).toBeTruthy();
      await fireEvent.press(screen.getByTestId('empty-wider'));
      await settle();
      expect(listingRequests().at(-1)).toMatchObject({ aroundRadius: 50_000 });
    });
  });

  it('loads more pages as you scroll, without showing a listing twice', async () => {
    mockSearch.mockImplementation(
      async ({ requests }: { requests: { hitsPerPage: number; page?: number }[] }) => {
        const request = requests[0]!;
        if (request.hitsPerPage === 0) return facets({});
        return request.page === 0
          ? page([RECORD], { nbHits: 2, nbPages: 2 })
          : page([RECORD, { ...RECORD, objectID: 'l2' }], { nbHits: 2, nbPages: 2 });
      },
    );
    await render(<ListingSearchScreen />);
    await type('elden');
    await act(async () => {
      screen.getByTestId('search-results').props.onEndReached();
    });
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
    expect(listingRequests().at(-1)).toMatchObject({ page: 1 });
    expect(screen.getAllByTestId(/^listing-tile-/)).toHaveLength(2);
  });

  it('keeps the results when loading more fails, and tries again at the end of the list', async () => {
    let failNext = true;
    mockSearch.mockImplementation(
      async ({ requests }: { requests: { hitsPerPage: number; page?: number }[] }) => {
        const request = requests[0]!;
        if (request.hitsPerPage === 0) return facets({});
        if (request.page === 1 && failNext) {
          failNext = false;
          throw new Error('network');
        }
        return request.page === 0
          ? page([RECORD], { nbHits: 2, nbPages: 2 })
          : page([{ ...RECORD, objectID: 'l2' }], { nbHits: 2, nbPages: 2 });
      },
    );
    await render(<ListingSearchScreen />);
    await type('elden');
    const endReached = async () => {
      await act(async () => {
        screen.getByTestId('search-results').props.onEndReached();
      });
      await act(async () => {
        jest.advanceTimersByTime(0);
      });
    };
    await endReached();
    expect(screen.getAllByTestId(/^listing-tile-/)).toHaveLength(1);
    await endReached();
    expect(screen.getAllByTestId(/^listing-tile-/)).toHaveLength(2);
  });

  it('shows an error, or says search isn’t set up', async () => {
    mockSearch.mockRejectedValue(new Error('network'));
    await render(<ListingSearchScreen />);
    await type('elden');
    expect(screen.getByTestId('search-error')).toBeTruthy();
    mockSearch.mockResolvedValue(page([RECORD]));
    await fireEvent.press(screen.getByText('Try again'));
    await settle();
    expect(screen.getByTestId('listing-tile-l1')).toBeTruthy();

    mockConfigured = false;
    await type('elden ring');
    expect(screen.getByTestId('search-not-configured')).toBeTruthy();
  });
});
