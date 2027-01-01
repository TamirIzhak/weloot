import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react-native';
import { createRef, type ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '@/components';
import { HOME_POOL, useMatchFeed } from '@/features/home/feeds';
import { CopiesScreen, FeedScreen } from '@/features/home/FeedScreen';
import { HomeScreen, type HomeHandle } from '@/features/home/HomeScreen';
import { useHomeConsole } from '@/features/home/homeConsole';
import { useListingsByIds } from '@/features/home/homeData';
import { useBrowsingLocation } from '@/features/location/browsingLocation';
import { CLOSED_MS, useSuggestions } from '@/features/home/suggestions';
import { useStill } from '@/features/home/still';
import { useNews } from '@/features/news/news';
import type { Conversation } from '@/features/offers/offersApi';
import { TabBarVisibilityProvider } from '@/navigation/TabBarVisibility';

const mockPush = jest.fn();
const mockRequireAuth = jest.fn();
const mockSearch = jest.fn();
const mockCallable = jest.fn();
const mockGetDoc = jest.fn();
let mockViewer = {
  uid: undefined as string | undefined,
  excludedUserIds: [] as string[],
  radiusKm: 25,
  pending: false,
};
let mockMatches: { id: string; data: Record<string, unknown> }[] = [];

const mockMatchListeners = new Set<(list: typeof mockMatches) => void>();
let mockFocused = true;
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn() }),
  useIsFocused: () => mockFocused,
}));
let mockNewForYou: { id: string; data: Record<string, unknown> }[] = [];
const mockUpdateDoc = jest.fn();
jest.mock('@/features/search/useViewer', () => ({ useViewer: () => mockViewer }));
jest.mock('@/features/auth/authGate', () => ({
  useRequireAuth: () => (reason: string, action: () => void) => mockRequireAuth(reason, action),
}));
let mockConversations: Conversation[] = [];
let mockMine: { status: string }[] = [];
let mockWants: unknown[] = [];
jest.mock('@/features/offers/offersApi', () => ({ useMyConversations: () => mockConversations }));
jest.mock('@/features/listings/myListings', () => ({
  useMyListings: () => ({ status: 'ready', listings: mockMine }),
}));
jest.mock('@/features/wantlist/wantlistApi', () => ({
  useWantlist: () => ({ status: 'ready', items: mockWants }),
}));
jest.mock('@/features/profile/usePublicProfile', () => ({
  usePublicProfile: (uid: string | undefined) =>
    uid ? { status: 'ready', profile: { username: uid } } : { status: 'loading' },
}));
jest.mock('@/features/wantlist/useWantToggle', () => ({
  useWantToggle: () => ({
    isWanted: () => false,
    wishFor: () => undefined,
    isMarked: () => false,
    isLastMark: () => true,
    toggleOffer: jest.fn(),
  }),
}));
jest.mock('@/features/search/algolia', () => ({
  isSearchConfigured: () => true,
  searchClient: () => ({ searchForHits: mockSearch, clearCache: async () => undefined }),
}));
jest.mock('@react-native-firebase/analytics', () => ({
  getAnalytics: () => ({}),
  logEvent: jest.fn(),
}));
jest.mock('@react-native-firebase/app', () => ({ getApp: () => ({}) }));
jest.mock('@react-native-firebase/functions', () => ({
  getFunctions: () => ({}),
  httpsCallable: () => (input: unknown) => mockCallable(input),
}));
jest.mock('@react-native-firebase/firestore', () => ({
  getFirestore: () => ({}),
  collection: (_db: unknown, ...segments: string[]) => segments.join('/'),
  doc: (_db: unknown, ...segments: string[]) => segments.join('/'),
  query: (ref: string) => ref,
  orderBy: () => null,
  limit: () => null,
  onSnapshot: (q: string, onNext: (s: unknown) => void) => {
    const source = q.startsWith('newForYou') ? mockNewForYou : mockMatches;
    const send = (list: typeof source) =>
      onNext({ docs: list.map((m) => ({ id: m.id, data: () => m.data })) });
    send(source);
    if (q.startsWith('matches')) mockMatchListeners.add(send);
    return () => void mockMatchListeners.delete(send);
  },
  updateDoc: (...args: unknown[]) => mockUpdateDoc(...args),
  serverTimestamp: () => 'SERVER_TIME',
  getDoc: (path: string) => mockGetDoc(path),
}));

const at = (ms: number) => ({ toMillis: () => ms });
const listing = (userId: string, igdbGameId: number, gameTitle: string, status = 'active') => ({
  userId,
  igdbGameId,
  platform: 'ps5',
  gameTitle,
  condition: 'good',
  hasCase: true,
  notes: '',
  isForTrade: true,
  isForSale: false,
  photoPaths: [],
  hasPhotos: false,
  status,
  location: { lat: 32.08, lng: 34.78, geohash: 'sv8wr', areaName: 'Tel Aviv' },
  createdAt: at(1),
  updatedAt: at(1),
});
const LISTINGS: Record<string, ReturnType<typeof listing>> = {
  'listings/p1': listing('bob', 1, 'Perfect Game'),
  'listings/m1': listing('me', 9, 'My Game'),
  'listings/w1': listing('carol', 2, 'Wanted Game'),
  'listings/w2': listing('carol', 3, 'Paused Game', 'paused'),
};
const match = (other: string, ids: string[], perfect: boolean, score: number) => ({
  id: other,
  data: {
    theirListingIds: ids,
    myListingIds: perfect ? ['m1'] : [],
    perfect,
    score,
    updatedAt: at(1),
  },
});
const RECORD = {
  objectID: 'n1',
  userId: 'dave',
  igdbGameId: 4,
  gameTitle: 'Fresh Game',
  platform: 'switch',
  condition: 'like_new',
  isForTrade: true,
  isForSale: false,
  hasPhotos: true,
  areaName: 'Haifa',
  _geoloc: { lat: 32.79, lng: 34.99 },
  genres: ['adventure'],
  createdAtMs: 1,
};

const SAFE_AREA = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
const renderHome = (ui: ReactElement = <HomeScreen />) =>
  render(
    <SafeAreaProvider initialMetrics={SAFE_AREA}>
      <TabBarVisibilityProvider>
        <ToastProvider>{ui}</ToastProvider>
      </TabBarVisibilityProvider>
    </SafeAreaProvider>,
  );

async function settle() {
  await act(async () => {
    jest.advanceTimersByTime(300);
  });
  await act(async () => undefined);
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  mockFocused = true;
  useStill.setState({ atHome: true, still: false });
  useNews.setState({ ready: true, noticed: {}, home: false, fresh: [] });
  mockViewer = { uid: undefined, excludedUserIds: [], radiusKm: 25, pending: false };
  mockMatches = [];
  mockNewForYou = [];
  mockConversations = [];
  mockMine = [];
  mockWants = [];
  useHomeConsole.setState({ platform: null });
  useSuggestions.setState({ ready: true, closed: {} });
  mockUpdateDoc.mockResolvedValue(undefined);
  useBrowsingLocation.setState({ location: null });
  mockSearch.mockResolvedValue({ results: [{ hits: [RECORD], nbHits: 1, nbPages: 1 }] });
  mockCallable.mockResolvedValue({ data: { games: [] } });
  mockGetDoc.mockImplementation(async (path: string) => {
    const data = LISTINGS[path];
    if (data?.status !== 'active')
      throw Object.assign(new Error('denied'), { code: 'firestore/permission-denied' });
    return { data: () => data };
  });
});

afterEach(() => {
  jest.useRealTimers();
});

describe('Home feed', () => {
  it('shows a guest new listings and an invitation to join, no matches', async () => {
    await renderHome();
    await settle();
    expect(screen.getByText('Games')).toBeTruthy();
    expect(screen.getByText('Fresh Game')).toBeTruthy();
    expect(screen.queryByTestId('home-for-you')).toBeNull();
    await fireEvent.press(screen.getByTestId('home-join-cta'));
    expect(mockRequireAuth).toHaveBeenCalledWith('profile', expect.any(Function));
  });

  const hit = (objectID: string, extra: Record<string, unknown> = {}) => ({
    ...RECORD,
    objectID,
    igdbGameId: 100 + objectID.charCodeAt(0),
    gameTitle: `Game ${objectID}`,
    ...extra,
  });
  /** What the search for new listings finds, and the big one for the rest of Home. */
  const answer = (fresh: unknown[], pool: unknown[]) =>
    mockSearch.mockImplementation(
      async ({ requests }: { requests: { hitsPerPage: number }[] }) => ({
        results: [{ hits: requests[0]?.hitsPerPage === HOME_POOL ? pool : fresh }],
      }),
    );
  const tiles = (row: string) =>
    within(screen.getByTestId(row))
      .getAllByTestId(/^listing-tile-/)
      .map((tile) => String(tile.props.testID).replace('listing-tile-', ''));

  it('fills Home from two searches and shows each listing once', async () => {
    const sale = (agorot: number) => ({ isForSale: true, askingPriceAgorot: agorot });
    const a = hit('a', sale(5000));
    answer(
      [a, hit('b'), hit('c')],
      [
        a,
        hit('d', { ...sale(9000), genres: ['rpg'] }),
        hit('e', sale(10000)),
        hit('f', sale(10100)),
        hit('g', sale(100)),
        hit('h', sale(100)),
      ],
    );
    await renderHome();
    await settle();
    expect(mockSearch).toHaveBeenCalledTimes(2);
    // New ones first, then the nearest, cheap or not; ten at most.
    expect(tiles('home-near')).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
    expect(screen.queryByTestId('home-bargains')).toBeNull();
    // Only genres somebody lists.
    expect(screen.getAllByTestId(/^home-genre-/)).toHaveLength(2);
    await fireEvent.press(screen.getByTestId('home-genre-rpg'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/feed/[kind]', params: { kind: 'rpg' } });
  });

  it('lists up to three bargains that aren’t in the first row', async () => {
    const sale = (agorot: number) => ({ isForSale: true, askingPriceAgorot: agorot });
    answer(
      [],
      [
        ...'abcdefghij'.split('').map((id) => hit(id)),
        hit('k', sale(10100)),
        ...'lmno'.split('').map((id) => hit(id, sale(10000))),
      ],
    );
    await renderHome();
    await settle();
    expect(tiles('home-near')).toHaveLength(10);
    expect(tiles('home-bargains')).toEqual(['l', 'm', 'n']);
  });

  it('shows a console’s games when all of them are old, cheap and far', async () => {
    useBrowsingLocation.setState({
      location: { source: 'city', lat: 29.55, lng: 34.95, cityId: '2600' },
    });
    answer(
      [hit('a', { platform: 'ps5' })],
      [hit('b', { isForSale: true, askingPriceAgorot: 5000 })],
    );
    await renderHome();
    await settle();
    await fireEvent.press(screen.getByTestId('home-console-switch'));
    await settle();
    expect(tiles('home-near')).toEqual(['b']);
    expect(screen.queryByTestId('home-nothing')).toBeNull();
  });

  it('searches for a console with few games among the nearest, only then', async () => {
    const many = Array.from({ length: 20 }, (_, i) => hit(`g${i}`, { igdbGameId: 300 + i }));
    mockSearch.mockImplementation(async ({ requests }: { requests: { filters?: string }[] }) => ({
      results: [
        String(requests[0]?.filters).includes('xbox_one')
          ? { hits: [hit('x', { platform: 'xbox_one' })], nbHits: 1, nbPages: 1 }
          : { hits: many, nbHits: 500, nbPages: 5 },
      ],
    }));
    await renderHome();
    await settle();
    await fireEvent.press(screen.getByTestId('home-console-switch'));
    await settle();
    expect(mockSearch).toHaveBeenCalledTimes(2);
    await fireEvent.press(screen.getByTestId('home-console-xbox_one'));
    await settle();
    expect(mockSearch).toHaveBeenCalledTimes(3);
    expect(tiles('home-near')).toEqual(['x']);
  });

  it('says so when it couldn’t load, and tries again', async () => {
    mockSearch.mockRejectedValue(new Error('offline'));
    await renderHome();
    await settle();
    expect(screen.queryByTestId('home-nothing')).toBeNull();
    answer([hit('a')], []);
    await fireEvent.press(within(screen.getByTestId('home-error')).getByText('Try again'));
    await settle();
    expect(tiles('home-near')).toEqual(['a']);
  });

  describe('red dots (#210)', () => {
    beforeEach(() => {
      mockViewer = { ...mockViewer, uid: 'me' };
      mockMatches = [match('bob', ['p1'], true, 5)];
    });

    it('leads to a new perfect match: a dot on the tab, then on its game until it is opened', async () => {
      useNews.setState({ noticed: { me: { matches: [] } } });
      mockFocused = false;
      const view = await renderHome();
      await settle();
      expect(useNews.getState().home).toBe(true);
      expect(screen.queryByTestId('new-p1')).toBeNull();
      await view.unmount();
      mockFocused = true;
      await renderHome();
      await settle();
      expect(useNews.getState().home).toBe(false);
      expect(screen.getByTestId('new-p1')).toBeTruthy();
      await fireEvent.press(screen.getByTestId('listing-tile-p1'));
      expect(screen.queryByTestId('new-p1')).toBeNull();
      expect(useNews.getState().noticed.me?.matches).toEqual(['bob']);
    });

    it('says nothing about matches that were there before the dots', async () => {
      mockFocused = false;
      await renderHome();
      await settle();
      expect(useNews.getState().home).toBe(false);
      expect(useNews.getState().noticed.me?.matches).toEqual(['bob']);
    });

    it('waits for what the phone remembers', async () => {
      useNews.setState({ ready: false });
      await renderHome();
      await settle();
      expect(useNews.getState().noticed).toEqual({});
    });

    it('marks a found game as seen only once Home is open', async () => {
      mockNewForYou = [
        {
          id: 'w1',
          data: {
            listingId: 'w1',
            igdbGameId: 2,
            platform: 'ps5',
            gameTitle: 'Wanted Game',
            areaName: 'Tel Aviv',
            alertKey: 'w_2_any',
            pushed: false,
            createdAt: at(1),
          },
        },
      ];
      mockWants = [{ id: '2_any' }];
      useNews.setState({ noticed: { me: { matches: ['bob'] } } });
      mockFocused = false;
      const view = await renderHome();
      await settle();
      expect(mockUpdateDoc).not.toHaveBeenCalled();
      expect(useNews.getState().home).toBe(true);
      await view.unmount();
      mockFocused = true;
      await renderHome();
      await settle();
      expect(mockUpdateDoc).toHaveBeenCalled();
      expect(screen.getByTestId('new-w1')).toBeTruthy();
    });
  });

  it('shows other games after a pull, new listings first, and asks at most once a minute', async () => {
    const many = Array.from({ length: 30 }, (_, i) =>
      hit(`g${i}`, { igdbGameId: 100 + i, gameTitle: `Game ${i}` }),
    );
    const answer = (hits: unknown[]) =>
      mockSearch.mockResolvedValue({ results: [{ hits, nbHits: hits.length, nbPages: 1 }] });
    answer(many);
    const ref = createRef<HomeHandle>();
    await renderHome(<HomeScreen ref={ref} />);
    await settle();
    const shown = () =>
      within(screen.getByTestId('home-near'))
        .getAllByText(/^(Game \d+|Brand New)$/)
        .map((node) => node.props.children as string);
    const pull = () =>
      act(async () => {
        await ref.current?.load();
        ref.current?.deal();
      });
    const first = shown();
    await pull();
    // Dealt from what was loaded.
    expect(mockSearch).toHaveBeenCalledTimes(2);
    const second = shown();
    expect(second.some((title) => first.includes(title))).toBe(false);

    await act(async () => {
      jest.advanceTimersByTime(61_000);
    });
    answer([...many, hit('new', { igdbGameId: 999, gameTitle: 'Brand New' })]);
    await pull();
    expect(mockSearch).toHaveBeenCalledTimes(4);
    expect(shown()[0]).toBe('Brand New');
  });

  it('shows copies of one game as one card, which opens them all', async () => {
    const zelda = { igdbGameId: 7346, gameTitle: 'Zelda' };
    answer(
      [hit('a', zelda), hit('b', zelda), hit('c', { ...zelda, platform: 'ps5' }), hit('d')],
      [hit('a', zelda), hit('e', zelda)],
    );
    await renderHome();
    await settle();
    // Another console is another game to swap.
    expect(tiles('home-near')).toEqual(['a', 'c', 'd']);
    expect(within(screen.getByTestId('listing-tile-a')).getByText(/3 copies/)).toBeTruthy();
    expect(within(screen.getByTestId('listing-tile-c')).queryByText(/copies/)).toBeNull();
    await fireEvent.press(screen.getByTestId('listing-tile-a'));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/copies/[id]',
      params: { id: '7346', platform: 'switch', title: 'Zelda' },
    });
    await fireEvent.press(screen.getByTestId('listing-tile-d'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/listings/[id]', params: { id: 'd' } });
  });

  it('lists every copy of a game', async () => {
    mockSearch.mockResolvedValue({
      results: [{ hits: [hit('a'), hit('b', { igdbGameId: 197 })], nbHits: 2, nbPages: 1 }],
    });
    await renderHome(<CopiesScreen igdbGameId={197} platform="switch" withOlder={false} />);
    await settle();
    expect(mockSearch.mock.calls[0]?.[0].requests[0]).toMatchObject({
      filters: 'platform:switch AND igdbGameId:197',
    });
    expect(screen.getAllByTestId(/^listing-tile-/)).toHaveLength(2);
  });

  it('filters the whole page by console without searching again', async () => {
    answer(
      [hit('a'), hit('b', { platform: 'ps5' })],
      [hit('d', { platform: 'ps5', isForSale: true, askingPriceAgorot: 5000 }), hit('e')],
    );
    await renderHome();
    await settle();
    await fireEvent.press(screen.getByTestId('home-console-ps5'));
    await settle();
    expect(mockSearch).toHaveBeenCalledTimes(2);
    expect(tiles('home-near')).toEqual(['b', 'd']);
    await fireEvent.press(screen.getByTestId('home-near-all'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/feed/[kind]',
      params: { kind: 'near', platform: 'ps5' },
    });
    // A console nobody lists for: says so, shows the others' games, and a way back.
    await fireEvent.press(screen.getByTestId('home-console-xbox_one'));
    expect(tiles('home-near')).toEqual(['a', 'b', 'd', 'e']);
    await fireEvent.press(screen.getByTestId('home-nothing-go'));
    expect(useHomeConsole.getState().platform).toBeNull();
  });

  it('opens a category nearest first, from anywhere', async () => {
    useBrowsingLocation.setState({
      location: { source: 'city', lat: 32.79, lng: 34.99, cityId: '4000' },
    });
    await renderHome(<FeedScreen kind="bargains" />);
    await settle();
    const request = (mockSearch.mock.calls[0]?.[0] as { requests: Record<string, unknown>[] })
      .requests[0];
    expect(request).toMatchObject({
      aroundLatLng: '32.79, 34.99',
      filters: 'isForSale:true AND askingPriceAgorot:0 TO 10000',
    });
    expect(request).not.toHaveProperty('aroundRadius');
    expect(screen.getByText('Fresh Game')).toBeTruthy();
  });

  it('asks only for the last two weeks, without the viewer’s own or blocked listings', async () => {
    mockViewer = { uid: 'me', excludedUserIds: ['me', 'troll'], radiusKm: 10, pending: false };
    useBrowsingLocation.setState({
      location: { source: 'city', lat: 32.79, lng: 34.99, cityId: '4000' },
    });
    await renderHome();
    await settle();
    const request = (mockSearch.mock.calls[0]?.[0] as { requests: Record<string, unknown>[] })
      .requests[0];
    expect(request).toMatchObject({ query: '', aroundRadius: 10_000 });
    expect(String(request?.filters)).toMatch(
      /^createdAtMs > \d+ AND NOT userId:"me" AND NOT userId:"troll"$/,
    );
    expect(screen.getByText('Games near you')).toBeTruthy();
  });

  it('keeps matches to the chosen distance once a location is set', async () => {
    mockViewer = { uid: 'me', excludedUserIds: ['me'], radiusKm: 25, pending: false };
    mockMatches = [match('bob', ['p1'], true, 120)];
    // Haifa, some 80 km from the listing in Tel Aviv.
    useBrowsingLocation.setState({
      location: { source: 'city', lat: 32.79, lng: 34.99, cityId: '4000' },
    });
    const near = await renderHook(() => useMatchFeed('perfect', 10));
    await act(async () => undefined);
    expect(near.result.current).toEqual([]);
    mockViewer = { ...mockViewer, radiusKm: 100 };
    const far = await renderHook(() => useMatchFeed('perfect', 10));
    await act(async () => undefined);
    expect(far.result.current?.map((t) => t.id)).toEqual(['p1']);
  });

  it('stays as it is after a change to Wanted, until a pull or another tab (#253)', async () => {
    mockViewer = { ...mockViewer, uid: 'me' };
    mockMatches = [match('bob', ['p1'], true, 90)];
    const home = createRef<HomeHandle>();
    await renderHome(<HomeScreen ref={home} />);
    await settle();
    expect(screen.getByText('Perfect Game')).toBeTruthy();
    const matchesBecome = async (list: typeof mockMatches) => {
      await act(async () => mockMatchListeners.forEach((send) => send(list)));
      await settle();
    };

    // A game was taken off Wanted: the perfect match goes, and another comes.
    await act(async () => useStill.getState().hold());
    await matchesBecome([match('carol', ['w1'], false, 10)]);
    expect(screen.getByText('Perfect Game')).toBeTruthy();
    expect(screen.queryByText('Wanted Game')).toBeNull();
    await act(async () => home.current?.deal());
    expect(screen.queryByText('Perfect Game')).toBeNull();
    expect(screen.getByText('Wanted Game')).toBeTruthy();

    await act(async () => useStill.getState().hold());
    await matchesBecome([match('bob', ['p1'], true, 90)]);
    expect(screen.queryByText('Perfect Game')).toBeNull();
    await act(async () => useStill.getState().openTab('search'));
    expect(screen.getByText('Perfect Game')).toBeTruthy();
    // On another tab there's nothing to hold still.
    await act(async () => useStill.getState().hold());
    expect(useStill.getState().still).toBe(false);
  });

  it('puts the best perfect match first in "For you", each game once', async () => {
    mockViewer = { uid: 'me', excludedUserIds: ['me'], radiusKm: 25, pending: false };
    mockMatches = [match('bob', ['p1'], true, 120), match('carol', ['w1', 'w2'], false, 20)];
    await renderHome();
    await settle();
    expect(tiles('home-for-you')).toEqual(['p1', 'w1']);
    expect(screen.getAllByText('Perfect Game')).toHaveLength(1);
    expect(screen.queryByText('Paused Game')).toBeNull();

    await fireEvent.press(screen.getByTestId('home-for-you-all'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/feed/[kind]',
      params: { kind: 'wanted' },
    });
    await fireEvent.press(screen.getByTestId('listing-tile-w1'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/listings/[id]', params: { id: 'w1' } });
  });

  it('offers the next step to a swap: list a game, then fill the Wanted list', async () => {
    mockViewer = { uid: 'me', excludedUserIds: ['me'], radiusKm: 25, pending: false };
    const first = await renderHome();
    await settle();
    await fireEvent.press(screen.getByTestId('home-next-step-go'));
    expect(mockPush).toHaveBeenLastCalledWith('/add');
    await first.unmount();

    mockMine = [{ status: 'active' }];
    const second = await renderHome();
    await settle();
    await fireEvent.press(screen.getByTestId('home-next-step-go'));
    expect(mockPush).toHaveBeenLastCalledWith('/search');
    await second.unmount();

    mockWants = [{}];
    await renderHome();
    await settle();
    expect(screen.queryByTestId('home-next-step')).toBeNull();
  });

  it('closes its suggestions one by one, for a month', async () => {
    mockViewer = { uid: 'me', excludedUserIds: ['me'], radiusKm: 25, pending: false };
    const first = await renderHome();
    await settle();
    await fireEvent.press(screen.getByTestId('close-add'));
    expect(screen.queryByTestId('home-next-step')).toBeNull();
    await first.unmount();

    // Closing "list a game" doesn't close what comes after it.
    mockMine = [{ status: 'active' }];
    await renderHome();
    await settle();
    expect(screen.getByTestId('home-next-step')).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();
    expect(useSuggestions.getState().close('want')).toBeUndefined();

    const { merge } = useSuggestions.persist.getOptions();
    const closed = { add: Date.now() - CLOSED_MS - 1, want: Date.now() - 1000 };
    const read = merge?.({ closed }, useSuggestions.getState());
    expect(Object.keys(read?.closed ?? {})).toEqual(['want']);
  });

  it('shows real "wanted near you" counts from the server for the browsing location', async () => {
    mockViewer = { uid: 'me', excludedUserIds: ['me'], radiusKm: 25, pending: false };
    useBrowsingLocation.setState({
      location: { source: 'city', lat: 32.79, lng: 34.99, cityId: '4000' },
    });
    mockCallable.mockResolvedValue({
      data: { games: [{ igdbGameId: 1, gameTitle: 'Zelda', platform: 'switch', count: 4 }] },
    });
    await renderHome();
    await settle();
    expect(mockCallable).toHaveBeenCalledWith({ lat: 32.79, lng: 34.99, radiusKm: 25 });
    expect(screen.getByText('4 near you want Zelda (Switch)')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('home-console-ps5'));
    expect(screen.queryByTestId('home-wanted-near')).toBeNull();
  });

  it('shows what alerts found, marks it seen, and records an opening', async () => {
    mockViewer = { uid: 'me', excludedUserIds: ['me'], radiusKm: 25, pending: false };
    mockNewForYou = [
      {
        id: 'p1',
        data: {
          listingId: 'p1',
          igdbGameId: 1,
          platform: 'ps5',
          gameTitle: 'Perfect Game',
          areaName: 'Tel Aviv',
          alertKey: 'w_1_any',
          pushed: false,
          createdAt: at(1),
        },
      },
    ];
    mockWants = [{ id: '1_any' }];
    await renderHome();
    await settle();
    expect(screen.getByText('For you')).toBeTruthy();
    expect(mockUpdateDoc).toHaveBeenCalledWith('newForYou/me/items/p1', { seenAt: 'SERVER_TIME' });
    await fireEvent.press(screen.getAllByTestId('listing-tile-p1')[0]!);
    expect(mockUpdateDoc).toHaveBeenCalledWith('newForYou/me/items/p1', {
      openedAt: 'SERVER_TIME',
    });
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/listings/[id]', params: { id: 'p1' } });
  });

  it('leaves out what was found for a game that is off Wanted by now, but not what an alert found', async () => {
    mockViewer = { uid: 'me', excludedUserIds: ['me'], radiusKm: 25, pending: false };
    const found = (id: string, alertKey: string) => ({
      id,
      data: {
        listingId: id,
        igdbGameId: 1,
        platform: 'ps5',
        gameTitle: 'Game',
        areaName: 'Tel Aviv',
        alertKey,
        pushed: false,
        createdAt: at(1),
      },
    });
    mockNewForYou = [found('p1', 'w_1_any'), found('w1', 'a_x')];
    mockWants = [{ id: '2_any' }];
    await renderHome();
    await settle();
    expect(tiles('home-for-you')).toEqual(['w1']);
  });

  it('reads the matched games again after a pull', async () => {
    mockViewer = { uid: 'me', excludedUserIds: ['me'], radiusKm: 25, pending: false };
    mockMatches = [match('bob', ['p1'], true, 90)];
    const home = createRef<HomeHandle>();
    await renderHome(<HomeScreen ref={home} />);
    await settle();
    const reads = () => mockGetDoc.mock.calls.filter(([path]) => path === 'listings/p1').length;
    const before = reads();
    await act(async () => void (await home.current?.load()));
    await settle();
    expect(reads()).toBeGreaterThan(before);
    expect(screen.getByText('Perfect Game')).toBeTruthy();
  });

  it('doesn’t count who wants your games nearby without a location', async () => {
    mockViewer = { uid: 'me', excludedUserIds: ['me'], radiusKm: 25, pending: false };
    await renderHome();
    await settle();
    expect(mockCallable).not.toHaveBeenCalled();
    expect(screen.queryByTestId('home-wanted-near')).toBeNull();
  });
});

describe('feed hooks', () => {
  it('keeps the order of IDs and drops listings that can’t be read', async () => {
    const { result } = await renderHook(() => useListingsByIds(['w1', 'w2', 'p1']));
    await act(async () => undefined);
    expect(result.current.status === 'ready' && result.current.value.map((l) => l.id)).toEqual([
      'w1',
      'p1',
    ]);
  });

  it('lists every one-way listing in "wanted", and one per mutual match in "perfect"', async () => {
    mockViewer = { uid: 'me', excludedUserIds: ['me'], radiusKm: 25, pending: false };
    mockMatches = [match('bob', ['p1', 'w1'], true, 120), match('carol', ['w1'], false, 20)];
    const perfect = await renderHook(() => useMatchFeed('perfect', 10));
    const wanted = await renderHook(() => useMatchFeed('wanted', 10));
    await act(async () => undefined);
    expect(perfect.result.current?.map((t) => t.id)).toEqual(['p1']);
    expect(wanted.result.current?.map((t) => t.id)).toEqual(['w1']);
  });
});
