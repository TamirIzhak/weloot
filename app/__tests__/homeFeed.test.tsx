import { logEvent } from '@react-native-firebase/analytics';
import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react-native';
import { createRef, type ComponentProps, type ReactElement } from 'react';
import { useSharedValue } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '@/components';
import { HOME_POOL, useMatchFeed } from '@/features/home/feeds';
import { CopiesScreen, FeedScreen } from '@/features/home/FeedScreen';
import { HomeScreen as Screen, type HomeHandle } from '@/features/home/HomeScreen';
import { useListingsByIds } from '@/features/home/homeData';
import { useBrowsingLocation } from '@/features/location/browsingLocation';
import { useStill } from '@/features/home/still';
import { usePublishMode } from '@/features/listings/publishMode';
import { useNews } from '@/features/news/news';
import type { Conversation } from '@/features/offers/offersApi';
import { TabBarVisibilityProvider } from '@/navigation/TabBarVisibility';

const mockPush = jest.fn();
const mockRequireAuth = jest.fn();
const mockSearch = jest.fn();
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
let mockBoards: object | undefined;
const mockToggle = jest.fn();
const mockAddWant = jest.fn();
const mockOfferOwned = jest.fn();
jest.mock('@/features/library/libraryApi', () => ({ useOfferOwned: () => mockOfferOwned }));
jest.mock('@react-native-firebase/auth', () => ({
  getAuth: () => ({ currentUser: { uid: 'me' } }),
}));
jest.mock('@/features/offers/offersApi', () => ({ useMyConversations: () => mockConversations }));
jest.mock('@/features/listings/myListings', () => ({
  useMyListings: () => ({ status: 'ready', listings: mockMine }),
}));
jest.mock('@/features/wantlist/wantlistApi', () => ({
  useWantlist: () => ({ status: 'ready', items: mockWants }),
  addWant: (...args: unknown[]) => mockAddWant(...args),
}));
jest.mock('@/features/profile/usePublicProfile', () => ({
  usePublicProfile: (uid: string | undefined) =>
    uid ? { status: 'ready', profile: { username: uid } } : { status: 'loading' },
}));
jest.mock('@/features/wantlist/useWantToggle', () => ({
  useWantToggle: () => ({
    isWanted: () => false,
    wishFor: () => undefined,
    toggle: mockToggle,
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
  httpsCallable: () => jest.fn(),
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
/** At the top of the page. */
function HomeScreen(props: Pick<ComponentProps<typeof Screen>, 'ref' | 'onTop'>) {
  return <Screen {...props} scrollY={useSharedValue(0)} />;
}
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
  mockBoards = undefined;
  mockUpdateDoc.mockResolvedValue(undefined);
  mockAddWant.mockResolvedValue(undefined);
  useBrowsingLocation.setState({ location: null });
  mockSearch.mockResolvedValue({ results: [{ hits: [RECORD], nbHits: 1, nbPages: 1 }] });
  mockGetDoc.mockImplementation(async (path: string) => {
    if (path === 'config/home') return { data: () => mockBoards };
    const data = LISTINGS[path];
    if (data?.status !== 'active')
      throw Object.assign(new Error('denied'), { code: 'firestore/permission-denied' });
    return { data: () => data };
  });
});

afterEach(() => {
  jest.useRealTimers();
});

// Whole screens of games: on a busy machine one can take longer than the usual five seconds.
jest.setTimeout(20_000);

describe('Home feed', () => {
  it('shows a guest the stage and what was just listed, no matches', async () => {
    await renderHome();
    await settle();
    expect(screen.getByTestId('home-stage')).toBeTruthy();
    expect(screen.getByText('Just listed')).toBeTruthy();
    expect(tiles('home-fresh')).toEqual(['n1']);
  });

  const hit = (objectID: string, extra: Record<string, unknown> = {}) => ({
    ...RECORD,
    objectID,
    igdbGameId: 100 + objectID.charCodeAt(0),
    gameTitle: `Game ${objectID}`,
    ...extra,
  });
  /** What the search for the newest finds, and the one for bargains. */
  const answer = (newest: unknown[], cheap: unknown[] = []) =>
    mockSearch.mockImplementation(
      async ({ requests }: { requests: { hitsPerPage: number }[] }) => ({
        results: [{ hits: requests[0]?.hitsPerPage === HOME_POOL ? newest : cheap }],
      }),
    );
  const tiles = (row: string) =>
    within(screen.getByTestId(row))
      .getAllByTestId(/^listing-tile-/)
      .map((tile) => String(tile.props.testID).replace('listing-tile-', ''));

  const sale = (agorot: number) => ({ isForSale: true, askingPriceAgorot: agorot });

  it("closes the stage's map in on the nearest listing, whatever was listed last", async () => {
    useBrowsingLocation.setState({
      location: { source: 'city', lat: 32.79, lng: 34.99, cityId: '4000' },
    });
    answer(
      [0.15, 0.1, 0.03, 0.06].map((away, i) =>
        hit(`n${i}`, {
          igdbGameId: 200 + i,
          coverImageId: `co${i}`,
          createdAtMs: 100 - i,
          _geoloc: { lat: 32.79 + away, lng: 34.99 },
        }),
      ),
    );
    await renderHome();
    await settle();
    await fireEvent.press(screen.getByTestId('home-stage-near'));
    // Only the one that's pressed on the map says how far it is: 0.03 of a degree.
    const stage = within(screen.getByTestId('home-stage'));
    expect(stage.getAllByText(/km/).map((text) => text.props.children)).toEqual(['~3 km']);
  });
  const named = (ids: string, extra: (i: number) => Record<string, unknown> = () => ({})) =>
    ids.split('').map((id, i) => hit(id, { createdAtMs: 1000 - i, ...extra(i) }));

  it('fills Home from two searches over all of Israel, each game once', async () => {
    useBrowsingLocation.setState({
      location: { source: 'city', lat: 32.79, lng: 34.99, cityId: '4000' },
    });
    answer(named('abcdefgh'), [
      hit('a', sale(5000)),
      ...named('pqrs', (i) => sale(9000 - i * 1000)),
    ]);
    await renderHome();
    await settle();
    expect(mockSearch).toHaveBeenCalledTimes(2);
    for (const [call] of mockSearch.mock.calls)
      expect(call.requests[0]).not.toHaveProperty('aroundRadius');
    expect(tiles('home-fresh')).toEqual(['a', 'b', 'c', 'd', 'e']);
    // Full rows of three, the cheapest first; the one left over is further down.
    expect(tiles('home-bargains')).toEqual(['r', 'q', 'p']);
    expect(tiles('home-more')).toEqual(['s', 'f', 'g', 'h']);
  });

  it('has no wall of one or two bargains', async () => {
    answer(
      named('abcde'),
      named('pq', () => sale(5000)),
    );
    await renderHome();
    await settle();
    expect(screen.queryByTestId('home-bargains')).toBeNull();
    expect(tiles('home-more')).toEqual(['p', 'q']);
  });

  it('draws only the start of a long list, with a way to all of it', async () => {
    answer(Array.from({ length: 100 }, (_, i) => hit(`g${i}`, { igdbGameId: 300 + i })));
    await renderHome();
    await settle();
    expect(tiles('home-more')).toHaveLength(5);
    expect(screen.queryByTestId('home-all-games')).toBeNull();
  });

  it('leads to all the games from the end of a short one', async () => {
    answer(named('abcdefg'));
    await renderHome();
    await settle();
    await fireEvent.press(screen.getByTestId('home-all-games'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/feed/[kind]',
      params: { kind: 'games' },
    });
  });

  it('says what is new since yesterday to a member, only when it is', async () => {
    mockViewer = { ...mockViewer, uid: 'me' };
    answer(named('abcde', () => ({ createdAtMs: Date.now() })));
    const view = await renderHome();
    await settle();
    expect(screen.getByText('New since yesterday')).toBeTruthy();
    expect(screen.getByTestId('new-a')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('listing-tile-a'));
    expect(screen.queryByTestId('new-a')).toBeNull();
    await view.unmount();
    answer(named('abcde'));
    await renderHome();
    await settle();
    expect(screen.getByText('Just listed')).toBeTruthy();
    expect(screen.queryByTestId('new-a')).toBeNull();
  });

  describe('boards', () => {
    const game = (igdbGameId: number, count?: number) => ({
      igdbGameId,
      title: `Board ${igdbGameId}`,
      platforms: ['ps5', 'switch'],
      coverImageId: 'co1',
      ...(count ? { count } : {}),
    });

    it('shows what is swapped most, or wanted most until there are enough swaps', async () => {
      mockBoards = { swapped: [], wanted: [game(1, 9), game(2, 4), game(3, 3)], released: [] };
      const view = await renderHome();
      await settle();
      expect(screen.getByTestId('home-wanted')).toBeTruthy();
      await fireEvent.press(screen.getByTestId('home-wanted-2'));
      expect(mockPush).toHaveBeenLastCalledWith({
        pathname: '/copies/[id]',
        params: { id: '2', title: 'Board 2' },
      });
      await view.unmount();
      mockBoards = { ...mockBoards, swapped: [game(5, 9), game(6, 4), game(7, 3)] };
      await renderHome();
      await settle();
      expect(screen.getByTestId('home-swapped')).toBeTruthy();
      expect(screen.queryByTestId('home-wanted')).toBeNull();
    });

    it('brings a card of what just came out forward, and adds it to your wanted games', async () => {
      mockBoards = { released: [game(1), game(2), game(3)] };
      await renderHome();
      await settle();
      await fireEvent.press(screen.getByTestId('home-released-3'));
      expect(mockPush).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByTestId('home-released-want'));
      expect(mockToggle).toHaveBeenCalledWith(expect.objectContaining({ igdbGameId: 3 }));
      await fireEvent.press(screen.getByTestId('home-released-3'));
      expect(mockPush).toHaveBeenCalledTimes(1);
    });

    it('has the top ten traders, oneself too, without who was blocked', async () => {
      mockViewer = { ...mockViewer, uid: 'u3', excludedUserIds: ['u3', 'u1'] };
      mockBoards = {
        traders: Array.from({ length: 10 }, (_, i) => ({ userId: `u${i}`, count: 20 - i })),
      };
      const view = await renderHome();
      await settle();
      expect(screen.getAllByTestId(/^home-trader-/)).toHaveLength(9);
      const label = (place: number) =>
        String(screen.getByTestId(`home-trader-${place}`).props.accessibilityLabel);
      expect(label(1)).toContain('u0');
      expect(label(3)).toContain('u3');
      expect(label(4)).toContain('u4');
      await view.unmount();
      mockBoards = {
        traders: [
          { userId: 'u1', count: 9 },
          { userId: 'u4', count: 5 },
        ],
      };
      await renderHome();
      await settle();
      expect(screen.queryByTestId('home-traders')).toBeNull();
    });

    it('leaves them out when there are none, or they can’t be read', async () => {
      await renderHome();
      await settle();
      for (const part of ['swapped', 'wanted', 'released'])
        expect(screen.queryByTestId(`home-${part}`)).toBeNull();
    });
  });

  it('lets a guest pick their game, then swap or sell it', async () => {
    const pictured = (id: string, igdbGameId: number) =>
      hit(id, { igdbGameId, coverImageId: 'co1' });
    answer([pictured('a', 11), pictured('b', 12), pictured('c', 13)]);
    await renderHome();
    await settle();
    await fireEvent.press(screen.getByTestId('home-start'));
    await fireEvent.press(screen.getByTestId('pick-11_switch'));
    expect(screen.queryByTestId('home-stage')).toBeNull();
    await fireEvent.press(screen.getByTestId('home-hero-sell-it'));
    expect(usePublishMode.getState().mode).toBe('price');
    expect(mockOfferOwned).toHaveBeenLastCalledWith(
      expect.objectContaining({ igdbGameId: 11, platform: 'switch' }),
      expect.any(Function),
    );
    // What WeLoot put there isn't something they asked for.
    await fireEvent.press(screen.getByTestId('home-hero-swap-it'));
    expect(usePublishMode.getState().mode).toBe('swap');
    mockOfferOwned.mock.calls.at(-1)?.[1]();
    expect(mockAddWant).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('home-hero-get'));
    // Not their own game for itself.
    expect(screen.queryByTestId('pick-11_switch')).toBeNull();
    await fireEvent.press(screen.getByTestId('pick-13_switch'));
    await fireEvent.press(screen.getByTestId('home-hero-swap-it'));
    mockOfferOwned.mock.calls.at(-1)?.[1]();
    expect(mockAddWant).toHaveBeenCalledWith('me', expect.objectContaining({ igdbGameId: 13 }));
  });

  it('asks a guest again at the end of the page, and counts what they do', async () => {
    const did = () =>
      jest
        .mocked(logEvent)
        .mock.calls.map(([, name, params]) => [name, params] as unknown)
        .filter((event) => String((event as unknown[])[0]).startsWith('guest_'));
    answer([hit('a', { igdbGameId: 11, coverImageId: 'co1' })]);
    const onTop = jest.fn();
    await renderHome(<HomeScreen onTop={onTop} />);
    await settle();
    jest.mocked(logEvent).mockClear();
    await fireEvent.press(screen.getByTestId('home-start-end'));
    expect(onTop).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('pick-11_switch'));
    expect(onTop).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('home-hero-mine')).toBeTruthy();
    expect(did()).toEqual([
      ['guest_start_pressed', { from: 'end' }],
      ['guest_game_picked', { from: 'end' }],
    ]);
  });

  it('asks a member without a listed game, and not one with', async () => {
    mockViewer = { ...mockViewer, uid: 'me' };
    const view = await renderHome();
    await settle();
    expect(screen.getByTestId('home-start')).toBeTruthy();
    expect(screen.queryByTestId('home-start-end')).toBeNull();
    expect(screen.queryByTestId('home-stage')).toBeNull();
    await view.unmount();
    mockMine = [{ status: 'active' }];
    await renderHome();
    await settle();
    expect(screen.queryByTestId('home-start')).toBeNull();
  });

  it('says so when it couldn’t load, and tries again', async () => {
    mockSearch.mockRejectedValue(new Error('offline'));
    await renderHome();
    await settle();
    expect(screen.queryByTestId('home-nothing')).toBeNull();
    answer([hit('a')]);
    await fireEvent.press(within(screen.getByTestId('home-error')).getByText('Try again'));
    await settle();
    expect(tiles('home-fresh')).toEqual(['a']);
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
      await fireEvent.press(screen.getByTestId('home-hero-go'));
      expect(mockPush).toHaveBeenLastCalledWith({
        pathname: '/swap/[listingId]',
        params: { listingId: 'p1', mine: 'm1' },
      });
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
    const shown = () => tiles('home-fresh');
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
    expect(second.some((id) => first.includes(id))).toBe(false);

    await act(async () => {
      jest.advanceTimersByTime(61_000);
    });
    answer([...many, hit('new', { igdbGameId: 999, gameTitle: 'Brand New' })]);
    await pull();
    expect(mockSearch).toHaveBeenCalledTimes(4);
    expect(shown()[0]).toBe('new');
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
    expect(tiles('home-fresh')).toEqual(['a', 'c', 'd']);
    expect(screen.getByTestId('listing-tile-a').props.accessibilityLabel).toMatch(/3 listings/);
    expect(screen.getByTestId('listing-tile-c').props.accessibilityLabel).not.toMatch(
      /\d listings/,
    );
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

  it('asks without the viewer’s own or blocked listings', async () => {
    mockViewer = { uid: 'me', excludedUserIds: ['me', 'troll'], radiusKm: 10, pending: false };
    await renderHome();
    await settle();
    for (const [call] of mockSearch.mock.calls)
      expect(call.requests[0].filters).toMatch(/NOT userId:"me" AND NOT userId:"troll"$/);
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
    expect(screen.getByTestId('home-hero-swap')).toBeTruthy();
    const matchesBecome = async (list: typeof mockMatches) => {
      await act(async () => mockMatchListeners.forEach((send) => send(list)));
      await settle();
    };

    // A game was taken off Wanted: the perfect match goes, and another comes.
    await act(async () => useStill.getState().hold());
    await matchesBecome([match('carol', ['w1'], false, 10)]);
    expect(screen.getByTestId('home-hero-swap')).toBeTruthy();
    await act(async () => home.current?.deal());
    expect(screen.queryByTestId('home-hero-swap')).toBeNull();

    await act(async () => useStill.getState().hold());
    await matchesBecome([match('bob', ['p1'], true, 90)]);
    expect(screen.queryByTestId('home-hero-swap')).toBeNull();
    await act(async () => useStill.getState().openTab('search'));
    expect(screen.getByTestId('home-hero-swap')).toBeTruthy();
    // On another tab there's nothing to hold still.
    await act(async () => useStill.getState().hold());
    expect(useStill.getState().still).toBe(false);
  });

  it('leads with an offer that waits for an answer, before a possible swap', async () => {
    mockViewer = { uid: 'me', excludedUserIds: ['me'], radiusKm: 25, pending: false };
    mockMatches = [match('bob', ['p1'], true, 120)];
    const game = (ownerId: string, gameTitle: string) => ({
      ownerId,
      igdbGameId: 1,
      gameTitle,
      platform: 'ps5',
    });
    mockConversations = [
      {
        id: 'C1',
        participants: ['dana', 'me'],
        unread: {},
        about: [],
        open: {
          O1: {
            fromUid: 'dana',
            toUid: 'me',
            itemsFrom: ['a'],
            itemsTo: ['b'],
            items: { a: game('dana', 'Theirs'), b: game('me', 'Mine') },
            cashAgorot: 4000,
            cashPayerId: 'dana',
            state: 'pending',
            waitsFor: ['me'],
            at: at(1),
          },
        },
      } as unknown as Conversation,
    ];
    await renderHome();
    await settle();
    expect(screen.queryByTestId('home-hero-swap')).toBeNull();
    const hero = within(screen.getByTestId('home-hero-offer'));
    expect(hero.getByText(/Offer from .?dana/)).toBeTruthy();
    expect(hero.getByText(/40/)).toBeTruthy();
    await fireEvent.press(hero.getByTestId('home-hero-go'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/conversations/[id]',
      params: { id: 'C1' },
    });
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
    expect(tiles('home-fresh')).toEqual(['w1', 'n1']);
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
    expect(screen.getByTestId('home-hero-swap')).toBeTruthy();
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
