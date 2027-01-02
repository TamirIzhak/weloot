import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '@/components';
import { LibraryScreen } from '@/features/library/LibraryScreen';
import { useNews } from '@/features/news/news';

const mockPush = jest.fn();
const mockManage = jest.fn();
let mockState: Record<string, unknown> = { status: 'loading' };

const mockSetDoc = jest.fn();
const mockDeleteDoc = jest.fn();
let mockGames: { id: string; data: object }[] = [];
let mockWish: object | undefined;
jest.mock('@react-native-firebase/firestore', () => ({
  getFirestore: () => null,
  collection: (_db: unknown, ...segments: string[]) => segments.join('/'),
  doc: (...parts: (string | null)[]) => parts.filter(Boolean).join('/'),
  query: (ref: string) => ref,
  orderBy: () => null,
  serverTimestamp: () => 'SERVER_TIME',
  onSnapshot: (_ref: string, onNext: (s: unknown) => void) => {
    onNext({ docs: mockGames.map((d) => ({ id: d.id, data: () => d.data })) });
    return () => undefined;
  },
  getDoc: async () => ({ data: () => undefined }),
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
jest.mock('@/features/wantlist/useWantToggle', () => ({
  useWantToggle: () => ({ wishFor: () => mockWish }),
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
let mockConversations: unknown[] = [];
jest.mock('@/features/offers/offersApi', () => ({ useMyConversations: () => mockConversations }));
jest.mock('@/features/profile/usePublicProfile', () => ({
  usePublicProfile: (uid: string) => ({ status: 'ready', profile: { username: `user_${uid}` } }),
}));
jest.mock('@/features/listings/myListings', () => ({
  useMyListings: () => mockState,
  manageListing: (...args: unknown[]) => mockManage(...args),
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

const listing = (overrides: Record<string, unknown> = {}) => ({
  id: 'l1',
  userId: 'u1',
  igdbGameId: 119133,
  platform: 'ps5',
  gameTitle: 'Elden Ring',
  condition: 'good',
  hasCase: true,
  notes: '',
  isForTrade: true,
  isForSale: true,
  askingPriceAgorot: 15000,
  photoPaths: [],
  hasPhotos: false,
  status: 'active',
  ...overrides,
});

beforeEach(() => {
  mockConversations = [];
  mockGames = [];
  mockWish = undefined;
  jest.clearAllMocks();
  mockManage.mockResolvedValue('paused');
  mockSetDoc.mockResolvedValue(undefined);
  mockDeleteDoc.mockResolvedValue(undefined);
  mockState = { status: 'ready', listings: [listing()] };
});

const show = () => render(wrap(<LibraryScreen uid="u1" />));
async function open() {
  await show();
  await fireEvent.press(screen.getByTestId('manage-l1'));
}
const owned = (igdbGameId: number, platform: string, gameTitle: string) => ({
  id: `${igdbGameId}_${platform}`,
  data: { igdbGameId, platform, gameTitle, createdAt: { toMillis: () => 1 } },
});

describe('a listed game', () => {
  it('says what a game is listed for, opens its page, and offers what can be done with it', async () => {
    await show();
    expect(screen.getByText(/Listed: Swap or ₪150/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('to-listing-l1'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/listings/[id]', params: { id: 'l1' } });
    expect(screen.queryByTestId('listing-actions')).toBeNull();
    await fireEvent.press(screen.getByTestId('manage-l1'));
    for (const id of ['share', 'swapped', 'sold', 'remove'])
      expect(screen.getByTestId(`action-${id}`)).toBeTruthy();
  });

  it('is corrected from its card, unless it is promised to someone', async () => {
    await show();
    await fireEvent.press(screen.getByTestId('edit-l1'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/listings/[id]/edit',
      params: { id: 'l1' },
    });
    mockState = { status: 'ready', listings: [listing({ status: 'reserved' })] };
    await screen.rerender(wrap(<LibraryScreen uid="u1" />));
    expect(screen.queryByTestId('edit-l1')).toBeNull();
  });

  it('opens the listing the user came to manage', async () => {
    await render(wrap(<LibraryScreen uid="u1" managing="l1" />));
    expect(screen.getByTestId('listing-actions')).toBeTruthy();
  });

  it('is listed or not by its switch, which moves at once and goes back if that fails', async () => {
    const at = (ms: number) => ({ toMillis: () => ms });
    mockState = { status: 'ready', listings: [listing({ updatedAt: at(1) })] };
    const { rerender } = await show();
    expect(screen.getByTestId('listed-l1').props.value).toBe(true);
    await fireEvent(screen.getByTestId('listed-l1'), 'valueChange', false);
    expect(mockManage).toHaveBeenCalledWith({ listingId: 'l1', action: 'pause' });
    expect(screen.getByTestId('listed-l1').props.value).toBe(false);
    // On the button above the list, and on the game.
    expect(screen.getAllByText('Not listed')).toHaveLength(2);

    mockState = { status: 'ready', listings: [listing({ status: 'paused', updatedAt: at(2) })] };
    await rerender(wrap(<LibraryScreen uid="u1" />));
    expect(screen.getByTestId('listed-l1').props.value).toBe(false);
    mockManage.mockRejectedValue(new Error('offline'));
    await fireEvent(screen.getByTestId('listed-l1'), 'valueChange', true);
    expect(mockManage).toHaveBeenCalledWith({ listingId: 'l1', action: 'resume' });
    await waitFor(() => expect(screen.getByTestId('listed-l1').props.value).toBe(false));
    expect(screen.getByText('Couldn’t update the listing. Try again.')).toBeTruthy();
  });

  it('says it is hidden, or listed again and for what, and can go back', async () => {
    await show();
    await fireEvent(screen.getByTestId('listed-l1'), 'valueChange', false);
    expect(await screen.findByText('Hidden. Only you can see it')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(mockManage).toHaveBeenLastCalledWith({ listingId: 'l1', action: 'resume' });
    mockState = { status: 'ready', listings: [listing({ status: 'paused' })] };
    await screen.unmount();
    await show();
    await fireEvent(screen.getByTestId('listed-l1'), 'valueChange', true);
    expect(await screen.findByText(/Listed again: Swap or ₪150/)).toBeTruthy();
  });

  it('has no switch while a deal holds it', async () => {
    mockState = { status: 'ready', listings: [listing({ status: 'reserved' })] };
    await show();
    expect(screen.getByText('Reserved')).toBeTruthy();
    expect(screen.queryByTestId('listed-l1')).toBeNull();
  });

  it('closes as Swapped after "Who with?"', async () => {
    await open();
    await fireEvent.press(screen.getByTestId('action-swapped'));
    expect(screen.getByText('Who with?')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('confirm-action'));
    expect(mockManage).toHaveBeenCalledWith({
      listingId: 'l1',
      action: 'closeTraded',
      closedWith: { kind: 'outside' },
    });
  });

  it('offers the deal counterpart and recent chats under "Who with?", and closes with them', async () => {
    const at = (ms: number) => ({ toMillis: () => ms });
    mockConversations = [
      {
        id: 'l1_chatter',
        about: ['l1'],
        open: {},
        participants: ['u1', 'chatter'],
        updatedAt: at(Date.now()),
      },
      {
        id: 'l9_dealer',
        about: ['l9'],
        participants: ['dealer', 'u1'],
        updatedAt: at(Date.now() - 60 * 24 * 3600 * 1000),
        open: { o1: { state: 'agreed', items: { l9: {}, l1: {} } } },
      },
      // Too old, and about something else.
      { id: 'l1_old', about: ['l1'], open: {}, participants: ['u1', 'old'], updatedAt: at(0) },
      { id: 'l7_x', about: ['l7'], open: {}, participants: ['u1', 'x'], updatedAt: at(Date.now()) },
    ];
    await open();
    await fireEvent.press(screen.getByTestId('action-swapped'));
    const choices = screen.getByTestId('who-with');
    expect(choices.children).toHaveLength(2);
    expect(screen.getByText('With user_dealer (your deal)')).toBeTruthy();
    expect(screen.getByText('With user_chatter')).toBeTruthy();
    expect(screen.queryByText('With user_old')).toBeNull();
    await fireEvent.press(screen.getByTestId('who-dealer'));
    expect(mockManage).toHaveBeenCalledWith({
      listingId: 'l1',
      action: 'closeTraded',
      closedWith: { kind: 'deal', userId: 'dealer', conversationId: 'l9_dealer' },
    });
  });

  it('asks before it is taken down, and keeps the game in the library', async () => {
    await open();
    await fireEvent.press(screen.getByTestId('action-remove'));
    expect(mockManage).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('confirm-action'));
    expect(mockManage).toHaveBeenCalledWith({ listingId: 'l1', action: 'remove' });
    await waitFor(() =>
      expect(mockSetDoc).toHaveBeenCalledWith(
        'library/u1/games/119133_ps5',
        expect.objectContaining({ gameTitle: 'Elden Ring' }),
      ),
    );
  });

  it('offers only what the listing was for', async () => {
    mockState = {
      status: 'ready',
      listings: [listing({ isForSale: false, askingPriceAgorot: undefined })],
    };
    await open();
    expect(screen.queryByTestId('action-sold')).toBeNull();
  });

  it('lights up what is listed, and shows each kind alone with how many there are', async () => {
    mockGames = [owned(5, 'ps5', 'Returnal'), owned(6, 'ps5', 'Hades')];
    mockState = {
      status: 'ready',
      listings: [
        listing({ coverImageId: 'co1' }),
        listing({ id: 'l2', igdbGameId: 7, gameTitle: 'Hidden one', status: 'paused' }),
      ],
    };
    await show();
    expect(screen.getByTestId('library-group-all')).toHaveTextContent('4All');
    expect(screen.getByTestId('library-group-lit')).toHaveTextContent('1Listed');
    expect(screen.getByTestId('library-group-dark')).toHaveTextContent('3Not listed');
    expect(screen.getAllByTestId('soft-cover')).toHaveLength(1);
    await fireEvent.press(screen.getByTestId('library-group-lit'));
    expect(screen.getByText('Elden Ring')).toBeTruthy();
    expect(screen.queryByText('Hidden one')).toBeNull();
    expect(screen.queryByText('Returnal')).toBeNull();
    await fireEvent.press(screen.getByTestId('library-group-dark'));
    expect(screen.queryByText('Elden Ring')).toBeNull();
    expect(screen.getByText('Hidden one')).toBeTruthy();
    expect(screen.getByText('Returnal')).toBeTruthy();
  });

  it('draws only the start of a big library, and the listing they came for whatever its place', async () => {
    mockGames = Array.from({ length: 1000 }, (_, i) => owned(i + 1, 'ps5', `Game ${i + 1}`));
    mockState = {
      status: 'ready',
      listings: Array.from({ length: 50 }, (_, i) =>
        listing({ id: `l${i}`, igdbGameId: 5000 + i, gameTitle: `Listed ${i}` }),
      ),
    };
    await render(wrap(<LibraryScreen uid="u1" limit={30} managing="l49" />));
    expect(screen.getAllByTestId(/^my-listing-/)).toHaveLength(30);
    expect(screen.getByTestId('my-listing-l49')).toBeTruthy();
    expect(screen.queryAllByTestId(/^owned-\d+_ps5$/)).toHaveLength(0);
    await fireEvent.changeText(screen.getByTestId('library-search'), 'game 999');
    expect(screen.getByTestId('owned-999_ps5')).toBeTruthy();
  });

  it('shows once when it is in the library too; closed ones only when asked for', async () => {
    mockGames = [owned(119133, 'ps5', 'Elden Ring'), owned(5, 'ps5', 'Returnal')];
    mockState = {
      status: 'ready',
      listings: [listing(), listing({ id: 'l2', gameTitle: 'Sold one', status: 'sold' })],
    };
    await show();
    expect(screen.getAllByText('Elden Ring')).toHaveLength(1);
    expect(screen.getByTestId('owned-5_ps5')).toBeTruthy();
    expect(screen.queryByText('Sold one')).toBeNull();
    await fireEvent.press(screen.getByTestId('closed-listings'));
    expect(screen.getByText('Sold one')).toBeTruthy();
    expect(screen.queryByTestId('manage-l2')).toBeNull();
  });
});

describe('a game from a swap', () => {
  beforeEach(() => {
    mockState = { status: 'ready', listings: [] };
  });

  it('asks once about a wanted game that came from a swap', async () => {
    useNews.setState({ ready: true, noticed: {} });
    mockWish = { id: '7_any', gameTitle: 'Zelda' };
    const game = owned(7, 'switch', 'Zelda');
    mockGames = [{ ...game, data: { ...game.data, fromDeal: 'l1_me' } }];
    const { unmount } = await show();
    expect(screen.getByText(/You got .*Zelda/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Keep it there'));
    expect(mockDeleteDoc).not.toHaveBeenCalled();
    await unmount();
    await show();
    expect(screen.queryByText(/You got .*Zelda/)).toBeNull();
  });

  describe('My library', () => {
    it('asks how to list from the switch of a game that was never listed', async () => {
      mockGames = [owned(5, 'ps5', 'Returnal')];
      await show();
      expect(screen.getByTestId('list-5_ps5').props.value).toBe(false);
      await fireEvent(screen.getByTestId('list-5_ps5'), 'valueChange', true);
      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/add/publish'));
    });

    it('removes a game at once, with a way back', async () => {
      mockGames = [owned(5, 'ps5', 'Returnal')];
      await show();
      await fireEvent.press(screen.getByTestId('owned-remove-5_ps5'));
      expect(mockDeleteDoc).toHaveBeenCalledWith('library/u1/games/5_ps5');
      expect(await screen.findByText('Removed from your library')).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
      expect(mockSetDoc).toHaveBeenCalledWith(
        'library/u1/games/5_ps5',
        expect.objectContaining({ gameTitle: 'Returnal' }),
      );
    });
  });
});

describe('a game from a push', () => {
  const game = {
    id: '7_ps5',
    data: {
      igdbGameId: 7,
      platform: 'ps5',
      gameTitle: 'Astro Bot',
      createdAt: { toMillis: () => 0 },
    },
  };

  it('goes straight to listing it, once', async () => {
    mockGames = [game];
    mockState = { status: 'ready', listings: [] };
    const done = jest.fn();
    const view = await render(wrap(<LibraryScreen uid="u1" offering="7_ps5" onOffered={done} />));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/add/publish'));
    await view.rerender(wrap(<LibraryScreen uid="u1" offering="7_ps5" onOffered={done} />));
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('only shows the library when the game is listed by now, or gone', async () => {
    mockGames = [game];
    mockState = { status: 'ready', listings: [listing({ igdbGameId: 7 })] };
    await render(wrap(<LibraryScreen uid="u1" offering="7_ps5" />));
    await render(wrap(<LibraryScreen uid="u1" offering="8_ps5" />));
    expect(mockPush).not.toHaveBeenCalled();
  });
});
