import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '@/components';
import { AddGamesScreen } from '@/features/library/AddGamesScreen';
import { useAddDraft } from '@/features/listings/addDraft';
import { PublishSheet } from '@/features/listings/PublishSheet';
import { usePublishMode } from '@/features/listings/publishMode';

/** A small Firestore: what's written is there at once. */
const mockDocs = new Map<string, Record<string, unknown>>();
const mockListeners = new Set<() => void>();
const mockPublish = jest.fn();
const mockManage = jest.fn();
const mockReplace = jest.fn();
let mockMine: unknown[] = [];
let mockPlaces: unknown[] = [];
const mockTell = () => mockListeners.forEach((tell) => tell());

jest.mock('@react-native-firebase/firestore', () => ({
  getFirestore: () => null,
  collection: (_db: unknown, ...segments: string[]) => segments.join('/'),
  doc: (...parts: (string | null)[]) => parts.filter(Boolean).join('/'),
  query: (ref: string) => ref,
  orderBy: () => null,
  serverTimestamp: () => ({ toMillis: () => 1 }),
  onSnapshot: (ref: string, onNext: (s: unknown) => void) => {
    const tell = () =>
      onNext({
        docs: [...mockDocs]
          .filter(([path]) => path.startsWith(`${ref}/`))
          .map(([path, data]) => ({ id: path.split('/').pop(), data: () => data })),
      });
    mockListeners.add(tell);
    tell();
    return () => mockListeners.delete(tell);
  },
  setDoc: async (path: string, data: Record<string, unknown>) => {
    mockDocs.set(path, data);
    mockTell();
  },
  deleteDoc: async (path: string) => {
    mockDocs.delete(path);
    mockTell();
  },
}));
jest.mock('@react-native-firebase/auth', () => ({
  getAuth: () => ({ currentUser: { uid: 'me' } }),
}));
jest.mock('@react-native-firebase/analytics', () => ({
  getAnalytics: jest.fn(),
  logEvent: jest.fn(),
}));
jest.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ status: 'signedIn', user: { uid: 'me' } }),
}));
jest.mock('@/features/auth/authGate', () => ({
  useRequireAuth: () => (_reason: string, action: () => void) => action(),
}));
jest.mock('@/features/notifications/push', () => ({ registerForPush: jest.fn() }));
jest.mock('@/features/listings/MyListing', () => ({ isLive: () => true }));
jest.mock('@/features/listings/myListings', () => ({
  useMyListings: () => ({ status: 'ready', listings: mockMine }),
  manageListing: (...args: unknown[]) => mockManage(...args),
}));
jest.mock('@/features/listings/SuggestToList', () => ({ Popular: () => null }));
jest.mock('@/features/listings/listingsApi', () => ({
  newListingId: () => 'req1',
  publishListing: (...args: unknown[]) => mockPublish(...args),
  publishErrorReason: (e: { reason?: string }) => e.reason,
}));
jest.mock('@/features/location/savedLocations', () => ({
  useSavedLocations: () => ({ status: 'ready', items: mockPlaces }),
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: mockReplace }) }));
const mockGames = [
  { objectID: '7', title: 'Zelda', platforms: ['switch'] },
  { objectID: '8', title: 'Elden Ring', platforms: ['ps5', 'ps4'] },
];
jest.mock('@/features/search/useGameSearch', () => ({
  useGameSearch: () => ({ status: 'ready', hits: mockGames }),
}));

const SAFE_AREA = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
const wrap = (ui: ReactElement) => (
  <SafeAreaProvider initialMetrics={SAFE_AREA}>
    <ToastProvider>{ui}</ToastProvider>
  </SafeAreaProvider>
);
const tap = async (id: string) => {
  await fireEvent.press(screen.getByTestId(id));
  await act(async () => undefined);
};
const paths = () => [...mockDocs.keys()];

beforeEach(() => {
  jest.clearAllMocks();
  mockDocs.clear();
  mockListeners.clear();
  mockMine = [];
  mockPlaces = [{ id: 'home', label: 'Home' }];
  mockPublish.mockResolvedValue('new1');
  mockManage.mockResolvedValue('removed');
  usePublishMode.setState({ mode: 'swap' });
});

describe('adding games', () => {
  const onDone = jest.fn();
  const show = (start: 'library' | 'wantlist' = 'library') =>
    render(wrap(<AddGamesScreen uid="me" start={start} onDone={onDone} />));

  it('adds one after another, and a second tap takes back', async () => {
    await show();
    await tap('add-7');
    await tap('add-8');
    // Only a game on several consoles has a question.
    await tap('add-on-ps4');
    expect(paths()).toEqual(['library/me/games/7_switch', 'library/me/games/8_ps4']);
    expect(screen.getByText('Done · 2 added')).toBeTruthy();
    await tap('add-7');
    expect(paths()).toEqual(['library/me/games/8_ps4']);
    await tap('add-done-button');
    expect(onDone).toHaveBeenCalledWith(1);
  });

  it('adds to the other list from the same page, for any console too', async () => {
    await show();
    await tap('add-to-wantlist');
    await tap('add-8');
    await tap('add-on-any');
    expect(paths()).toEqual(['wantlist/me/items/8_any']);
    await tap('add-done-button');
    expect(onDone).toHaveBeenCalledWith(0);
  });

  it('counts only what was added here, and Undo takes it off the count', async () => {
    mockDocs.set('library/me/games/7_switch', {
      igdbGameId: 7,
      platform: 'switch',
      gameTitle: 'Zelda',
      createdAt: { toMillis: () => 1 },
    });
    await show();
    expect(screen.getByText('Done')).toBeTruthy();
    await tap('add-8');
    await tap('add-on-ps5');
    expect(screen.getByText('Done · 1 added')).toBeTruthy();
    await tap('toast-action');
    expect(screen.getByText('Done')).toBeTruthy();
  });

  it('leaves a listed game alone: others see it', async () => {
    mockMine = [{ id: 'l1', igdbGameId: 7, platform: 'switch' }];
    await show();
    expect(screen.getByTestId('add-7').props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByText('Listed')).toBeTruthy();
    // Hidden for now: not said to be listed.
    mockMine = [{ id: 'l1', igdbGameId: 7, platform: 'switch', status: 'paused' }];
    await screen.unmount();
    await show();
    expect(screen.getByText('In library')).toBeTruthy();
  });

  describe('a game that is on Wanted', () => {
    beforeEach(async () => {
      mockDocs.set('wantlist/me/items/7_switch', {
        igdbGameId: 7,
        platform: 'switch',
        gameTitle: 'Zelda',
        createdAt: { toMillis: () => 1 },
      });
      await show();
      await tap('add-7');
    });
    const both = ['wantlist/me/items/7_switch', 'library/me/games/7_switch'];

    it('stays there until there is an answer', async () => {
      expect(screen.getByTestId('toast-ask')).toBeTruthy();
      expect(paths()).toEqual(both);
      await tap('toast-no');
      expect(paths()).toEqual(both);
      expect(screen.queryByTestId('toast-ask')).toBeNull();
    });

    it('leaves it on yes, and can be put back', async () => {
      await tap('toast-yes');
      expect(paths()).toEqual(['library/me/games/7_switch']);
      await tap('toast-action');
      expect(paths().sort()).toEqual([...both].sort());
    });

    it('takes the game back out when the tap was a mistake', async () => {
      await tap('toast-mistake');
      expect(paths()).toEqual(['wantlist/me/items/7_switch']);
    });
  });
});

describe('how to list a game', () => {
  const onClose = jest.fn();
  const show = () =>
    render(
      wrap(
        <PublishSheet
          uid="me"
          platform="switch"
          game={{ igdbGameId: 7, title: 'Zelda', platforms: ['switch'] }}
          onClose={onClose}
        />,
      ),
    );

  it('lists for a swap from the first address, once its condition is known', async () => {
    await show();
    expect(screen.queryByTestId('publish-price')).toBeNull();
    await tap('publish-go');
    expect(mockPublish).not.toHaveBeenCalled();
    await tap('publish-condition-good');
    await tap('publish-go');
    expect(mockPublish).toHaveBeenCalledWith({
      requestId: 'req1',
      locationId: 'home',
      listing: {
        igdbGameId: 7,
        platform: 'switch',
        condition: 'good',
        hasCase: true,
        notes: '',
        isForTrade: true,
        isForSale: false,
      },
    });
    expect(onClose).toHaveBeenCalled();
    expect(screen.getByText('Listed. Now everyone can see it')).toBeTruthy();
    // Undo takes the listing down and keeps the game, so the next time asks again.
    await tap('toast-action');
    expect(mockManage).toHaveBeenCalledWith({ listingId: 'new1', action: 'remove' });
    expect(paths()).toEqual(['library/me/games/7_switch']);
  });

  it('needs a price when there is one, and remembers the kind but not the price', async () => {
    await show();
    await tap('publish-mode-both');
    await tap('publish-condition-good');
    await tap('publish-go');
    expect(mockPublish).not.toHaveBeenCalled();
    expect(screen.getByText('Enter a price between ₪10 and ₪1,000.')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('publish-price'), '150');
    await tap('publish-go');
    expect(mockPublish).toHaveBeenCalledWith(
      expect.objectContaining({
        listing: expect.objectContaining({ isForTrade: true, askingPriceAgorot: 15000 }),
      }),
    );
    await screen.unmount();
    await show();
    expect(screen.getByTestId('publish-price').props.value).toBe('');
  });

  it('asks for an address when there is none', async () => {
    mockPlaces = [];
    await show();
    await tap('publish-condition-good');
    await tap('publish-go');
    expect(mockPublish).not.toHaveBeenCalled();
    expect(screen.getByTestId('publish-add-address')).toBeTruthy();
  });

  it('tries again only when that can help', async () => {
    mockPublish.mockRejectedValueOnce({});
    await show();
    await tap('publish-condition-good');
    await tap('publish-go');
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(mockPublish).toHaveBeenCalledTimes(2);
    await screen.unmount();
    mockPublish.mockRejectedValueOnce({ reason: 'phoneRequired' });
    await show();
    await tap('publish-condition-good');
    await tap('publish-go');
    expect(screen.getByRole('button', { name: 'Got it' })).toBeTruthy();
  });

  it('takes what was answered along to the whole form', async () => {
    await show();
    await tap('publish-condition-like_new');
    await tap('publish-more');
    expect(mockReplace).toHaveBeenCalledWith('/add/details');
    expect(useAddDraft.getState().filled).toMatchObject({
      condition: 'like_new',
      isForTrade: true,
    });
  });
});
