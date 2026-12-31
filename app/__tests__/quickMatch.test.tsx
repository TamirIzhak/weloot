import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { MAX_WANTLIST_ITEMS, type QuickMatchCard } from '@weloot/shared';

import { ToastProvider } from '@/components';
import { LibraryScreen } from '@/features/library/LibraryScreen';
import { QuickMatchScreen } from '@/features/quickMatch/QuickMatchScreen';
import { swiped } from '@/features/quickMatch/SwipeCard';

const mockSetDoc = jest.fn();
const mockDeleteDoc = jest.fn();
const mockCall = jest.fn();
const mockPush = jest.fn();
const mockRegisterForPush = jest.fn();
let mockState: Record<string, unknown> | undefined;
let mockCols: Record<string, { id: string; data: Record<string, unknown> }[]> = {};

jest.mock('@react-native-firebase/app', () => ({ getApp: () => ({}) }));
jest.mock('@react-native-firebase/functions', () => ({
  getFunctions: () => ({}),
  httpsCallable: (_f: unknown, name: string) => (input: unknown) => mockCall(name, input),
}));
jest.mock('@react-native-firebase/firestore', () => ({
  getFirestore: () => null,
  collection: (_db: unknown, ...segments: string[]) => segments.join('/'),
  doc: (parent: string | null, ...ids: string[]) => [parent, ...ids].filter(Boolean).join('/'),
  query: (ref: string) => ref,
  orderBy: () => null,
  serverTimestamp: () => 'SERVER_TIME',
  arrayUnion: (id: number) => ({ add: id }),
  arrayRemove: (id: number) => ({ remove: id }),
  getDoc: () => Promise.resolve({ data: () => undefined }),
  onSnapshot: (ref: string, onNext: (s: unknown) => void) => {
    onNext(
      ref.startsWith('quickMatch/')
        ? { data: () => mockState }
        : { docs: (mockCols[ref] ?? []).map((d) => ({ id: d.id, data: () => d.data })) },
    );
    return () => undefined;
  },
  setDoc: (...args: unknown[]) => mockSetDoc(...args),
  deleteDoc: (...args: unknown[]) => mockDeleteDoc(...args),
}));
jest.mock('@react-native-firebase/analytics', () => ({
  getAnalytics: () => ({}),
  logEvent: jest.fn(),
}));
jest.mock('@/features/auth/authGate', () => ({
  useRequireAuth: () => (_reason: string, action: () => void) => action(),
}));
jest.mock('@/features/notifications/push', () => ({
  registerForPush: (ask: boolean) => mockRegisterForPush(ask),
}));
jest.mock('@/features/search/useViewer', () => ({
  useViewer: () => ({ pending: false, radiusKm: 25 }),
}));
jest.mock('@/features/home/homeConsole', () => ({
  useHomeConsole: (pick: (s: { platform: string }) => unknown) => pick({ platform: 'ps5' }),
}));
jest.mock('@/features/location/browsingLocation', () => ({
  useBrowsingLocation: (pick: (s: unknown) => unknown) =>
    pick({ location: { source: 'city', lat: 32, lng: 34 } }),
}));
jest.mock('@/features/home/homeData', () => ({
  useListingsByIds: () => ({ status: 'ready', value: [] }),
}));
let mockPicked: object;
jest.mock('@/features/catalog/GameSearch', () => ({
  GameSearch: ({ onSelect }: { onSelect: (game: object) => void }) => {
    const { Text } = jest.requireActual('react-native') as typeof import('react-native');
    return (
      <Text testID="pick" onPress={() => onSelect(mockPicked)}>
        pick
      </Text>
    );
  },
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));

const card = (id: number, more: Partial<QuickMatchCard> = {}): QuickMatchCard => ({
  igdbGameId: id,
  title: `Game ${id}`,
  platforms: ['ps5'],
  platform: 'ps5',
  offered: 0,
  wanted: 0,
  reason: { kind: 'known' },
  ...more,
});

const SAFE_AREA = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
const show = (ui: React.ReactElement) =>
  render(
    <SafeAreaProvider initialMetrics={SAFE_AREA}>
      <ToastProvider>{ui}</ToastProvider>
    </SafeAreaProvider>,
  );
const open = async (cards: QuickMatchCard[], explaining = false) => {
  mockCall.mockImplementation((name: string) =>
    Promise.resolve({ data: name === 'quickMatchGames' ? { cards } : { swaps: [] } }),
  );
  const onExplained = jest.fn();
  await show(<QuickMatchScreen uid="me" explaining={explaining} onExplained={onExplained} />);
  return onExplained;
};
const press = async (answer: string) => {
  await fireEvent.press(screen.getByTestId(`quick-match-${answer}`));
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 300));
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  mockState = { platforms: ['ps5'], hidden: [] };
  mockCols = {};
  mockSetDoc.mockResolvedValue(undefined);
  mockDeleteDoc.mockResolvedValue(undefined);
});

describe('swiped', () => {
  it('right is yes, left is no, and a small move is nothing', () => {
    expect(swiped(120, 0)).toBe('want');
    expect(swiped(-120, 0)).toBe('skip');
    expect(swiped(30, 900)).toBe('want');
    expect(swiped(-30, -900)).toBe('skip');
    expect(swiped(30, 0)).toBeNull();
    // Flicked back towards the middle.
    expect(swiped(-30, 900)).toBeNull();
  });
});

describe('Quick Match', () => {
  it('explains itself first and starts only with a console', async () => {
    mockState = undefined;
    const onExplained = await open([card(1)]);
    expect(screen.getByTestId('quick-match-intro')).toBeTruthy();
    // The console from Home is already chosen: without it there's nothing to start.
    await fireEvent.press(screen.getByTestId('quick-match-console-ps5'));
    await fireEvent.press(screen.getByTestId('quick-match-start'));
    expect(mockSetDoc).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('quick-match-console-switch2'));
    await fireEvent.press(screen.getByTestId('quick-match-console-ps5'));
    await fireEvent.press(screen.getByTestId('quick-match-start'));
    expect(mockSetDoc).toHaveBeenCalledWith(
      'quickMatch/me',
      { platforms: ['ps5', 'switch2'] },
      { merge: true },
    );
    expect(onExplained).toHaveBeenCalled();
    expect(mockCall).not.toHaveBeenCalled();
  });

  it('saves each answer where it belongs, then looks for swaps', async () => {
    await open([
      card(1, { offered: 3, reason: { kind: 'offered' } }),
      card(2, { wanted: 1 }),
      card(3),
    ]);
    await waitFor(() => expect(screen.getByTestId('quick-card-1')).toBeTruthy());
    expect(mockCall).toHaveBeenCalledWith('quickMatchGames', {
      platforms: ['ps5'],
      near: { lat: 32, lng: 34, radiusKm: 25 },
    });
    await press('want');
    expect(mockSetDoc).toHaveBeenLastCalledWith(
      'wantlist/me/items/1_ps5',
      expect.objectContaining({ igdbGameId: 1, platform: 'ps5', gameTitle: 'Game 1' }),
    );
    expect(screen.getByTestId('quick-match-said')).toHaveTextContent(/3 people near you offer it/);
    await press('have');
    expect(mockSetDoc).toHaveBeenLastCalledWith('library/me/games/2_ps5', {
      igdbGameId: 2,
      platform: 'ps5',
      gameTitle: 'Game 2',
      createdAt: 'SERVER_TIME',
    });
    expect(screen.getByTestId('quick-match-said')).toHaveTextContent(/Someone near you wants it/);
    expect(screen.getByTestId('quick-match-offer')).toBeTruthy();
    await press('skip');
    expect(mockSetDoc).toHaveBeenLastCalledWith(
      'quickMatch/me',
      { hidden: { add: 3 } },
      { merge: true },
    );
    await waitFor(() => expect(screen.getByTestId('quick-match-end')).toBeTruthy());
    expect(mockCall).toHaveBeenLastCalledWith('quickMatchSwaps', {
      near: { lat: 32, lng: 34, radiusKm: 25 },
    });
    expect(screen.getByText('No swaps yet')).toBeTruthy();
    expect(mockRegisterForPush).toHaveBeenCalledWith(true);
  });

  it('takes an answer back', async () => {
    await open([card(1), card(2)]);
    await waitFor(() => expect(screen.getByTestId('quick-card-1')).toBeTruthy());
    await press('have');
    expect(screen.queryByTestId('quick-card-1')).toBeNull();
    await fireEvent.press(screen.getByTestId('quick-match-undo'));
    expect(mockDeleteDoc).toHaveBeenCalledWith('library/me/games/1_ps5');
    expect(screen.getByTestId('quick-card-1')).toBeTruthy();
  });

  it('brings the game back when the answer was not saved', async () => {
    mockSetDoc.mockRejectedValue(new Error('denied'));
    await open([card(1), card(2)]);
    await waitFor(() => expect(screen.getByTestId('quick-card-1')).toBeTruthy());
    await press('want');
    expect(screen.getByTestId('quick-card-1')).toBeTruthy();
  });

  it('keeps the game when the want list is full', async () => {
    mockCols['wantlist/me/items'] = Array.from({ length: MAX_WANTLIST_ITEMS }, (_, i) => ({
      id: `${i + 100}_ps5`,
      data: {
        igdbGameId: i + 100,
        platform: 'ps5',
        gameTitle: 'X',
        createdAt: { toMillis: () => 1 },
      },
    }));
    await open([card(1)]);
    await waitFor(() => expect(screen.getByTestId('quick-card-1')).toBeTruthy());
    await press('want');
    expect(mockSetDoc).not.toHaveBeenCalled();
    expect(screen.getByTestId('quick-card-1')).toBeTruthy();
  });

  it('says so when there is nothing left to answer', async () => {
    await open([]);
    await waitFor(() => expect(screen.getByTestId('quick-match-empty')).toBeTruthy());
  });
});

describe('adding to the stash', () => {
  it('asks for the console only when there are several, from an empty stash too', async () => {
    mockPicked = { objectID: '7', title: 'Zelda', platforms: ['switch'], coverImageId: 'co7' };
    await show(<LibraryScreen uid="me" />);
    await fireEvent.press(screen.getByText('Add a game'));
    await fireEvent.press(screen.getByTestId('pick'));
    expect(mockSetDoc).toHaveBeenCalledWith('library/me/games/7_switch', {
      igdbGameId: 7,
      platform: 'switch',
      gameTitle: 'Zelda',
      coverImageId: 'co7',
      createdAt: 'SERVER_TIME',
    });

    mockSetDoc.mockClear();
    mockPicked = { objectID: '8', title: 'Elden Ring', platforms: ['ps5', 'ps4'] };
    await fireEvent.press(screen.getByText('Add a game'));
    await fireEvent.press(screen.getByTestId('pick'));
    expect(mockSetDoc).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('owned-on-ps4'));
    expect(mockSetDoc).toHaveBeenCalledWith(
      'library/me/games/8_ps4',
      expect.objectContaining({ platform: 'ps4' }),
    );
  });

  it('leaves a game that is already there as it is', async () => {
    mockCols['library/me/games'] = [
      {
        id: '7_switch',
        data: {
          igdbGameId: 7,
          platform: 'switch',
          gameTitle: 'Zelda',
          createdAt: { toMillis: () => 1 },
        },
      },
    ];
    mockPicked = { objectID: '7', title: 'Zelda', platforms: ['switch'] };
    await show(<LibraryScreen uid="me" />);
    await fireEvent.press(screen.getByTestId('owned-add'));
    await fireEvent.press(screen.getByTestId('pick'));
    expect(mockSetDoc).not.toHaveBeenCalled();
    expect(screen.getByText('Already in your stash: Zelda')).toBeTruthy();
  });
});

describe('My library', () => {
  it('asks before removing a game', async () => {
    mockCols['library/me/games'] = [
      {
        id: '5_ps5',
        data: {
          igdbGameId: 5,
          platform: 'ps5',
          gameTitle: 'Returnal',
          createdAt: { toMillis: () => 1 },
        },
      },
    ];
    await show(<LibraryScreen uid="me" />);
    await fireEvent.press(screen.getByTestId('owned-remove-5_ps5'));
    expect(mockDeleteDoc).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('owned-remove-confirm'));
    await waitFor(() => expect(mockDeleteDoc).toHaveBeenCalledWith('library/me/games/5_ps5'));
  });
});
