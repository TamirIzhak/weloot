import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { MAX_WANTLIST_ITEMS } from '@weloot/shared';

import { ToastProvider } from '@/components';
import { useStill } from '@/features/home/still';
import { useBrowsingLocation } from '@/features/location/browsingLocation';
import { useWantToggle } from '@/features/wantlist/useWantToggle';
import { useTradePair } from '@/features/matches/tradePair';
import { WantlistScreen } from '@/features/wantlist/WantlistScreen';

const mockSetDoc = jest.fn();
const mockGetDoc = jest.fn();
const mockDeleteDoc = jest.fn();
const mockUpdateDoc = jest.fn();
const mockLogEvent = jest.fn();
const mockPush = jest.fn();
const mockNavigate = jest.fn();
const mockRequireAuth = jest.fn();
const mockRegisterForPush = jest.fn();
const mockSearch = jest.fn();
let mockDocs: { id: string; data: Record<string, unknown> }[] = [];
let mockCurrentUid: string | undefined = 'me';
let mockAuthState: unknown = { status: 'signedIn', user: { uid: 'me' } };

jest.mock('@react-native-firebase/firestore', () => ({
  getFirestore: () => ({}),
  collection: (_db: unknown, ...segments: string[]) => segments.join('/'),
  doc: (parent: string, ...ids: string[]) =>
    [...(typeof parent === 'string' ? [parent] : []), ...ids].join('/'),
  getDoc: (path: string) => mockGetDoc(path),
  query: (ref: string) => ref,
  orderBy: () => null,
  serverTimestamp: () => 'SERVER_TIME',
  onSnapshot: (_q: unknown, onNext: (s: unknown) => void) => {
    onNext({
      docs: mockDocs.map((d) => ({ id: d.id, data: () => d.data })),
    });
    return () => undefined;
  },
  setDoc: (...args: unknown[]) => mockSetDoc(...args),
  updateDoc: (...args: unknown[]) => mockUpdateDoc(...args),
  deleteDoc: (...args: unknown[]) => mockDeleteDoc(...args),
}));
let mockPerfect: unknown[] = [];
jest.mock('@/features/home/feeds', () => ({ useMatchFeed: () => mockPerfect }));
jest.mock('@/features/offers/offersApi', () => ({ useMyConversations: () => [] }));
jest.mock('@react-native-firebase/auth', () => ({
  getAuth: () => ({ currentUser: mockCurrentUid ? { uid: mockCurrentUid } : null }),
}));
jest.mock('@react-native-firebase/analytics', () => ({
  getAnalytics: () => ({}),
  logEvent: (...args: unknown[]) => mockLogEvent(...args),
}));
jest.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => mockAuthState }));
jest.mock('@/features/auth/authGate', () => ({
  useRequireAuth: () => (reason: string, action: () => void) => mockRequireAuth(reason, action),
}));
jest.mock('@/features/notifications/push', () => ({
  registerForPush: (ask: boolean) => mockRegisterForPush(ask),
}));
jest.mock('@/features/search/useViewer', () => ({
  useViewer: () => ({ uid: 'me', excludedUserIds: ['me'], radiusKm: 25, pending: false }),
}));
jest.mock('@/features/search/useListingSearch', () => ({
  SORTED_RESULTS: 1000,
  useListingSearch: (params: unknown) => mockSearch(params),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, navigate: mockNavigate }),
}));

const at = (ms: number) => ({ toMillis: () => ms });
const ELDEN = {
  id: '119133_ps5',
  data: { igdbGameId: 119133, platform: 'ps5', gameTitle: 'Elden Ring', createdAt: at(2) },
};
const ZELDA = {
  id: '119388_any',
  data: { igdbGameId: 119388, gameTitle: 'Zelda: Tears of the Kingdom', createdAt: at(1) },
};

const SAFE_AREA = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
const Providers = ({ children }: { children: ReactNode }) => (
  <SafeAreaProvider initialMetrics={SAFE_AREA}>
    <ToastProvider>{children}</ToastProvider>
  </SafeAreaProvider>
);
const renderScreen = (ui: ReactElement) => render(<Providers>{ui}</Providers>);

beforeEach(() => {
  jest.clearAllMocks();
  mockDocs = [ELDEN, ZELDA];
  mockSearch.mockReturnValue({ status: 'loading' });
  useBrowsingLocation.setState({ location: null });
  mockCurrentUid = 'me';
  mockAuthState = { status: 'signedIn', user: { uid: 'me' } };
  // A signed-in user goes straight through the gate.
  mockRequireAuth.mockImplementation((_reason: string, action: () => void) => action());
  mockSetDoc.mockResolvedValue(undefined);
  mockGetDoc.mockImplementation(async (path: string) => ({
    data: () => (path === 'games/119133' ? { coverImageId: 'co4jni' } : {}),
  }));
  mockDeleteDoc.mockResolvedValue(undefined);
  mockUpdateDoc.mockResolvedValue(undefined);
});

describe('useWantToggle', () => {
  it('knows which games are wanted, per console or any', async () => {
    const { result } = await renderHook(() => useWantToggle(), { wrapper: Providers });
    expect(result.current.isWanted(119133, 'ps5')).toBe(true);
    // An older console's copy that plays on it will do, not one of another maker.
    expect(result.current.isWanted(119133, 'ps4')).toBe(true);
    expect(result.current.isWanted(119133, 'xbox_one')).toBe(false);
    expect(result.current.isWanted(119388)).toBe(true);
  });

  it('takes the PS5 wish off from a PS4 copy', async () => {
    const copy = { igdbGameId: 119133, platform: 'ps4' as const, gameTitle: 'Elden Ring' };
    const { result } = await renderHook(() => useWantToggle(), { wrapper: Providers });
    await act(async () => result.current.toggle(copy));
    expect(mockDeleteDoc).toHaveBeenCalledWith('wantlist/me/items/119133_ps5');
  });

  it('adds a game with the server time and logs it, behind the want list sign-in', async () => {
    const { result } = await renderHook(() => useWantToggle(), { wrapper: Providers });
    await act(async () => {
      result.current.toggle({ igdbGameId: 1942, platform: 'switch', gameTitle: 'The Witcher 3' });
    });
    // Home doesn't move under the finger.
    expect(useStill.getState().still).toBe(true);
    expect(mockRequireAuth).toHaveBeenCalledWith('wantlist', expect.any(Function));
    expect(mockSetDoc).toHaveBeenCalledWith('wantlist/me/items/1942_switch', {
      igdbGameId: 1942,
      platform: 'switch',
      gameTitle: 'The Witcher 3',
      createdAt: 'SERVER_TIME',
    });
    expect(mockLogEvent).toHaveBeenCalledWith({}, 'wantlist_added', {
      igdb_game_id: 1942,
      platform: 'switch',
    });
  });

  it('asks for notifications with the first game on the list only', async () => {
    const want = { igdbGameId: 1942, platform: 'switch' as const, gameTitle: 'The Witcher 3' };
    const later = await renderHook(() => useWantToggle(), { wrapper: Providers });
    await act(async () => later.result.current.toggle(want));
    expect(mockRegisterForPush).not.toHaveBeenCalled();
    mockDocs = [];
    const first = await renderHook(() => useWantToggle(), { wrapper: Providers });
    await act(async () => first.result.current.toggle(want));
    expect(mockRegisterForPush).toHaveBeenCalledWith(true);
  });

  it('removes a wanted game', async () => {
    const { result } = await renderHook(() => useWantToggle(), { wrapper: Providers });
    await act(async () => {
      result.current.toggle({ igdbGameId: 119133, platform: 'ps5', gameTitle: 'Elden Ring' });
    });
    expect(mockDeleteDoc).toHaveBeenCalledWith('wantlist/me/items/119133_ps5');
    expect(mockSetDoc).not.toHaveBeenCalled();
  });

  it('adds for a guest once they have signed in (the pending action runs later)', async () => {
    mockAuthState = { status: 'signedOut' };
    mockCurrentUid = undefined;
    let pending: (() => void) | undefined;
    mockRequireAuth.mockImplementation((_reason: string, action: () => void) => {
      pending = action;
    });
    const { result } = await renderHook(() => useWantToggle(), { wrapper: Providers });
    result.current.toggle({ igdbGameId: 1942, gameTitle: 'The Witcher 3' });
    expect(mockSetDoc).not.toHaveBeenCalled();
    mockCurrentUid = 'new_user';
    await act(async () => {
      pending?.();
    });
    expect(mockSetDoc).toHaveBeenCalledWith('wantlist/new_user/items/1942_any', expect.anything());
  });

  describe('one offer at a time (#260)', () => {
    const offer = (id: string, more: object = {}) => ({
      id,
      igdbGameId: 119133,
      platform: 'ps5' as const,
      gameTitle: 'Elden Ring',
      ...more,
    });
    const marked = (...listingIds: string[]) => {
      mockDocs = [{ ...ELDEN, data: { ...ELDEN.data, listingIds } }];
    };
    const hook = async () =>
      (await renderHook(() => useWantToggle(), { wrapper: Providers })).result;

    it('marks only the offer that was tapped', async () => {
      marked('dan');
      const result = await hook();
      expect(result.current.isMarked(offer('dan'))).toBe(true);
      expect(result.current.isMarked(offer('noa'))).toBe(false);
      // A card for several copies stands for the game.
      expect(result.current.isMarked(offer('noa', { copies: 3 }))).toBe(true);
    });

    it('puts the game on Wanted with the first, and adds the next to it', async () => {
      mockDocs = [];
      const first = await hook();
      await act(async () => first.current.toggleOffer(offer('dan')));
      expect(mockSetDoc).toHaveBeenCalledWith(
        'wantlist/me/items/119133_ps5',
        expect.objectContaining({ listingIds: ['dan'] }),
      );
      marked('dan');
      const next = await hook();
      await act(async () => next.current.toggleOffer(offer('noa')));
      expect(mockUpdateDoc).toHaveBeenCalledWith('wantlist/me/items/119133_ps5', {
        listingIds: ['dan', 'noa'],
      });
      expect(mockDeleteDoc).not.toHaveBeenCalled();
    });

    it('takes one mark off, and the game with the last', async () => {
      marked('dan', 'noa');
      const two = await hook();
      expect(two.current.isLastMark(offer('dan'))).toBe(false);
      await act(async () => two.current.toggleOffer(offer('dan')));
      expect(mockUpdateDoc).toHaveBeenCalledWith('wantlist/me/items/119133_ps5', {
        listingIds: ['noa'],
      });
      expect(mockDeleteDoc).not.toHaveBeenCalled();
      marked('noa');
      const one = await hook();
      expect(one.current.isLastMark(offer('noa'))).toBe(true);
      await act(async () => one.current.toggleOffer(offer('noa')));
      expect(mockDeleteDoc).toHaveBeenCalledWith('wantlist/me/items/119133_ps5');
    });
  });

  it('takes an added game back, and puts a removed one back with its marks', async () => {
    mockDocs = [{ ...ELDEN, data: { ...ELDEN.data, listingIds: ['dan'] } }];
    const { result } = await renderHook(() => useWantToggle(), { wrapper: Providers });
    await act(async () => result.current.toggle({ igdbGameId: 1942, gameTitle: 'The Witcher 3' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(mockDeleteDoc).toHaveBeenLastCalledWith('wantlist/me/items/1942_any');
    await act(async () =>
      result.current.toggle({ igdbGameId: 119133, platform: 'ps5', gameTitle: 'Elden Ring' }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(mockSetDoc).toHaveBeenLastCalledWith('wantlist/me/items/119133_ps5', {
      igdbGameId: 119133,
      platform: 'ps5',
      gameTitle: 'Elden Ring',
      listingIds: ['dan'],
      createdAt: 'SERVER_TIME',
    });
  });

  it('tries again when a change was not saved', async () => {
    mockSetDoc.mockRejectedValueOnce(new Error('offline'));
    const { result } = await renderHook(() => useWantToggle(), { wrapper: Providers });
    await act(async () => result.current.toggle({ igdbGameId: 1942, gameTitle: 'The Witcher 3' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(mockSetDoc).toHaveBeenCalledTimes(2);
    expect(await screen.findByText(/Added to your wanted games/)).toBeTruthy();
  });

  it('refuses to grow past the limit', async () => {
    mockDocs = Array.from({ length: MAX_WANTLIST_ITEMS }, (_, i) => ({
      id: `${i + 1}_any`,
      data: { igdbGameId: i + 1, gameTitle: `Game ${i + 1}`, createdAt: at(i) },
    }));
    const { result } = await renderHook(() => useWantToggle(), { wrapper: Providers });
    await act(async () => {
      result.current.toggle({ igdbGameId: 99999, gameTitle: 'One more' });
    });
    expect(mockSetDoc).not.toHaveBeenCalled();
  });
});

describe('WantlistScreen', () => {
  it('draws and reads only the start of a full list, and finds the rest by name', async () => {
    mockDocs = Array.from({ length: MAX_WANTLIST_ITEMS }, (_, i) => ({
      id: `${i + 7001}_any`,
      data: { igdbGameId: i + 7001, gameTitle: `Game ${i + 1}`, createdAt: at(i) },
    }));
    await renderScreen(<WantlistScreen uid="me" limit={30} />);
    expect(screen.getAllByTestId(/^want-item-/)).toHaveLength(30);
    expect(mockGetDoc).toHaveBeenCalledTimes(30);
    await fireEvent.changeText(screen.getByTestId('wantlist-search'), 'game 499');
    expect(screen.getAllByTestId(/^want-item-/)).toHaveLength(1);
  });

  it('shows each game’s cover from the catalog, reading each game once', async () => {
    await renderScreen(<WantlistScreen uid="me" />);
    expect(await screen.findByTestId('want-cover-119133_ps5')).toBeTruthy();
    expect(screen.queryByTestId('want-cover-119388_any')).toBeNull();
    await screen.unmount();
    await renderScreen(<WantlistScreen uid="me" />);
    expect(screen.getByTestId('want-cover-119133_ps5')).toBeTruthy();
    expect(mockGetDoc).toHaveBeenCalledTimes(2);
  });

  const copy = (objectID: string, game: number, platform: string, more: object = {}) => ({
    objectID,
    igdbGameId: game,
    platform,
    isForSale: false,
    ...more,
  });
  const listed = (...hits: object[]) => mockSearch.mockReturnValue({ status: 'ready', hits });

  it('says how many copies are nearby and from what price, in one search, and opens them', async () => {
    useBrowsingLocation.setState({
      location: { source: 'city', lat: 32.08, lng: 34.78, cityId: '5000' },
    });
    listed(
      copy('a', 119133, 'ps5'),
      copy('b', 119133, 'ps4', { playsOn: ['ps5'], isForSale: true, askingPriceAgorot: 8000 }),
      copy('c', 119133, 'ps5', { isForSale: true, askingPriceAgorot: 9000 }),
      copy('d', 119133, 'xbox_one'),
    );
    await renderScreen(<WantlistScreen uid="me" />);
    expect(mockSearch).toHaveBeenLastCalledWith(
      expect.objectContaining({
        filters: { gameIds: [119133, 119388], excludeUserIds: ['me'] },
        area: { lat: 32.08, lng: 34.78, radiusKm: 25 },
      }),
    );
    expect(screen.getByTestId('want-copies-119133_ps5')).toHaveTextContent(
      /3 listings near you, from .*₪80/,
    );
    expect(screen.getByTestId('want-none-119388_any')).toHaveTextContent(/None near you now/);
    // What somebody has lights up, and nothing else.
    expect(screen.getByTestId('want-item-119133_ps5').props.className).toMatch(/border-primary/);
    expect(screen.getByTestId('want-item-119388_any').props.className).not.toMatch(
      /border-primary/,
    );
    await fireEvent.press(screen.getByTestId('want-copies-119133_ps5'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/copies/[id]',
      params: { id: 119133, title: 'Elden Ring', platform: 'ps5', older: '1' },
    });
  });

  it('opens the only copy itself, and counts a PS4 copy for PS5 even where the old switch was on', async () => {
    mockDocs = [{ ...ELDEN, data: { ...ELDEN.data, exactConsole: true } }, ZELDA];
    listed(copy('b', 119133, 'ps4', { playsOn: ['ps5'] }), copy('z', 119388, 'switch2'));
    await renderScreen(<WantlistScreen uid="me" />);
    expect(screen.getByTestId('want-copies-119133_ps5')).toHaveTextContent(/1 listing/);
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.getByTestId('want-copies-119388_any')).toHaveTextContent(/1 listing, to swap/);
    await fireEvent.press(screen.getByTestId('want-copies-119388_any'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/listings/[id]', params: { id: 'z' } });
  });

  it('puts what can be had first, and shows each kind alone with how many there are', async () => {
    listed(copy('z', 119388, 'switch2'));
    await renderScreen(<WantlistScreen uid="me" />);
    const drawn = () =>
      screen.getAllByTestId(/^want-item-/).map((row) => String(row.props.testID).slice(10));
    expect(drawn()).toEqual(['119388_any', '119133_ps5']);
    expect(screen.getByTestId('want-group-lit')).toHaveTextContent('1Available');
    await fireEvent.press(screen.getByTestId('want-group-dark'));
    expect(drawn()).toEqual(['119133_ps5']);
    await fireEvent.press(screen.getByTestId('want-group-lit'));
    expect(drawn()).toEqual(['119388_any']);
  });

  it('says nothing about copies until it knows', async () => {
    await renderScreen(<WantlistScreen uid="me" />);
    expect(screen.getByTestId('want-group-lit')).toHaveTextContent('–Available');
    expect(screen.queryByTestId(/^want-(none|copies)-/)).toBeNull();
  });

  it('lists the games with their console, and removes one at once, with a way back', async () => {
    await renderScreen(<WantlistScreen uid="me" />);
    expect(screen.getByText('Elden Ring')).toBeTruthy();
    expect(screen.getByText('PS5')).toBeTruthy();
    expect(screen.getByText('Any console')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('want-remove-119133_ps5'));
    expect(mockDeleteDoc).toHaveBeenCalledWith('wantlist/me/items/119133_ps5');
    expect(await screen.findByText('Removed from your wanted games')).toBeTruthy();
  });

  it('shares the want list as text (#50)', async () => {
    const { shareWantlist } = jest.requireMock('@/features/share/share') as {
      shareWantlist: jest.Mock;
    };
    await renderScreen(<WantlistScreen uid="me" />);
    await fireEvent.press(screen.getByTestId('wantlist-share'));
    expect(shareWantlist).toHaveBeenCalledWith(
      'Looking for: Elden Ring (PS5), Zelda: Tears of the Kingdom. Got one? Let’s swap on WeLoot: https://weloot.test',
    );
  });

  it('shows my game that gets a wanted one, and opens the two', async () => {
    mockPerfect = [
      {
        id: 'theirs',
        igdbGameId: 119133,
        gameTitle: 'Elden Ring',
        ownerId: 'dan',
        mine: { id: 'mine1', igdbGameId: 5, gameTitle: 'Returnal', coverImageId: 'co1' },
      },
    ];
    await renderScreen(<WantlistScreen uid="me" />);
    expect(screen.getAllByTestId(/^want-swap-/)).toHaveLength(1);
    await fireEvent.press(screen.getByLabelText('You can get it for Returnal'));
    expect(useTradePair.getState()).toMatchObject({ give: 'mine1', get: 'theirs' });
    mockPerfect = [];
  });
});
