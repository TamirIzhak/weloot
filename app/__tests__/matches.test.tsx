import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '@/components';
import { OFFER_WAITS_MS } from '@/features/matches/laterOffer';
import { MatchesScreen } from '@/features/matches/MatchesScreen';
import { useSwapChoices } from '@/features/matches/openSwaps';
import { useNews } from '@/features/news/news';
import { useRatingNews } from '@/features/news/useRatingNews';

const mockStart = jest.fn();
const mockPush = jest.fn();
let mockPerfect: unknown[] | null = [];
let mockChats: unknown[] = [];
let mockFocused = true;
let mockRatings = 4;

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useIsFocused: () => mockFocused,
}));
jest.mock('@/features/home/feeds', () => ({ SHELF_SIZE: 10, useMatchFeed: () => mockPerfect }));
jest.mock('@/features/offers/offersApi', () => {
  class OfferError extends Error {
    reason: string;
    constructor(reason: string) {
      super(reason);
      this.reason = reason;
    }
  }
  return {
    OfferError,
    useMyConversations: () => mockChats,
    startConversation: (...args: unknown[]) => mockStart(...args),
  };
});
jest.mock('@/features/auth/authGate', () => ({
  useRequireAuth: () => (_reason: string, action: () => void) => action(),
}));
jest.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({
    status: 'signedIn',
    user: { uid: 'me' },
    profile: { status: 'ready', profile: { ratingCount: mockRatings } },
  }),
}));
jest.mock('@/features/notifications/push', () => ({ registerForPush: jest.fn() }));
jest.mock('@/features/profile/usePublicProfile', () => ({
  usePublicProfile: () => ({ status: 'ready', profile: { username: 'Dan' } }),
}));
jest.mock('@/features/listings/grid/listingLabels', () => ({
  useListingLabels: () => ({ distance: '3 km' }),
}));
jest.mock('@/features/quickMatch/QuickMatchScreen', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return { QuickMatchScreen: () => <Text>games to answer</Text> };
});
jest.mock('@/features/quickMatch/quickMatchApi', () => ({
  useQuickMatchState: () => ({ platforms: ['ps5', 'switch'], hidden: [] }),
}));

const swap = (id: string, title: string) => ({
  id,
  igdbGameId: 1,
  gameTitle: title,
  platform: 'ps5',
  condition: 'good',
  areaName: 'Haifa',
  ownerId: `owner-${id}`,
  mine: { id: 'mine1', gameTitle: 'Returnal', platform: 'ps5', condition: 'like_new' },
});
const SAFE_AREA = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
const page = () => (
  <SafeAreaProvider initialMetrics={SAFE_AREA}>
    <ToastProvider>
      <MatchesScreen uid="me" />
    </ToastProvider>
  </SafeAreaProvider>
);
const tap = (id: string) => fireEvent.press(screen.getByTestId(id));
const wait = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });
let leave: (state: string) => void = () => undefined;
const OFFER = {
  listingId: 'a',
  opener: 'offer',
  offer: { itemsFrom: ['mine1'], itemsTo: ['a'], cashAgorot: 0 },
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockStart.mockResolvedValue({ conversationId: 'c1', created: true });
  mockPerfect = [swap('a', 'Elden Ring'), swap('b', 'Zelda')];
  mockChats = [];
  mockFocused = true;
  useSwapChoices.setState({ skipped: [], offered: [] });
  useNews.setState({ ready: true, noticed: {} });
});
afterEach(() => jest.useRealTimers());

describe('Matches', () => {
  it('shows a swap with both games, and the next after a skip that can be taken back', async () => {
    await render(page());
    expect(screen.getByText('Elden Ring')).toBeTruthy();
    expect(screen.getByText('Returnal')).toBeTruthy();
    expect(screen.getByText(/Haifa.* · 3 km/)).toBeTruthy();
    expect(useNews.getState().noticed.me?.swaps).toEqual(['a:mine1', 'b:mine1']);
    await tap('swap-skip');
    expect(screen.getByTestId('swap-b')).toBeTruthy();
    await tap('toast-action');
    expect(screen.getByTestId('swap-a')).toBeTruthy();
  });

  it('sends the offer after a moment', async () => {
    await render(page());
    await tap('swap-offer');
    expect(screen.getByTestId('swap-b')).toBeTruthy();
    await wait(OFFER_WAITS_MS - 100);
    expect(mockStart).not.toHaveBeenCalled();
    await wait(200);
    expect(mockStart).toHaveBeenCalledWith(OFFER);
    expect(screen.getByText('Offer sent')).toBeTruthy();
    expect(screen.getByText('Open chat')).toBeTruthy();
    await tap('toast-action');
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/conversations/[id]',
      params: { id: 'c1' },
    });
  });

  it('does not send an offer that was taken back, and shows it again', async () => {
    mockPerfect = [swap('a', 'Elden Ring')];
    await render(page());
    await tap('swap-offer');
    // Nothing jumps: the page stays on the swaps.
    expect(screen.getByTestId('matches-none')).toBeTruthy();
    await tap('toast-action');
    expect(screen.getByTestId('swap-a')).toBeTruthy();
    await wait(OFFER_WAITS_MS * 2);
    expect(mockStart).not.toHaveBeenCalled();
  });

  it('sends the first when a second is offered', async () => {
    await render(page());
    await tap('swap-offer');
    await tap('swap-offer');
    expect(mockStart).toHaveBeenCalledTimes(1);
    await wait(OFFER_WAITS_MS);
    expect(mockStart).toHaveBeenCalledTimes(2);
  });

  it('brings the swap back when the offer failed, and can try again', async () => {
    mockStart.mockRejectedValueOnce(new Error('offline'));
    await render(page());
    await tap('swap-offer');
    await wait(OFFER_WAITS_MS);
    expect(screen.getByTestId('swap-a')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(mockStart).toHaveBeenCalledTimes(2);
  });

  it('leaves out swaps that are already talked about, from either side', async () => {
    mockChats = [
      { listingId: 'a', participants: ['me', 'owner-a'] },
      { listingId: 'mine1', participants: ['me', 'owner-b'] },
    ];
    await render(page());
    expect(screen.queryByTestId(/^swap-/)).toBeNull();
    expect(screen.getByText('games to answer')).toBeTruthy();
  });

  it('opens on Quick Match without a swap, and stays there when one turns up', async () => {
    mockPerfect = [];
    const view = await render(page());
    expect(screen.getByText('games to answer')).toBeTruthy();
    mockPerfect = [swap('a', 'Elden Ring')];
    await view.rerender(page());
    expect(screen.getByText('games to answer')).toBeTruthy();
    expect(screen.getByText('Swaps (1)')).toBeTruthy();
    // Not seen yet: the dot stays, and coming back for it shows the swap.
    expect(useNews.getState().noticed.me?.swaps).toBeUndefined();
    await act(async () => useNews.setState({ matches: true }));
    mockFocused = false;
    await view.rerender(page());
    mockFocused = true;
    await view.rerender(page());
    expect(screen.getByTestId('swap-a')).toBeTruthy();
    expect(useNews.getState().noticed.me?.swaps).toEqual(['a:mine1']);
  });

  it('changes between the two pages, and keeps the chosen one after a visit elsewhere', async () => {
    useNews.setState({ matches: false });
    const view = await render(page());
    await tap('matches-tab-quick');
    // Which consoles its games are for, in words.
    expect(screen.getByText(/PS5 \+1/)).toBeTruthy();
    expect(screen.getByText('games to answer')).toBeTruthy();
    mockFocused = false;
    await view.rerender(page());
    mockFocused = true;
    await view.rerender(page());
    expect(screen.getByText('games to answer')).toBeTruthy();
    await tap('matches-tab-swaps');
    expect(screen.getByTestId('swap-a')).toBeTruthy();
  });
});

describe('leaving the app', () => {
  it('sends an offer that waits, right away', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    await jest.isolateModulesAsync(async () => {
      const { sendLater } = jest.requireActual<typeof import('@/features/matches/laterOffer')>(
        '@/features/matches/laterOffer',
      );
      const send = jest.fn();
      leave = (listen.mock.calls.at(-1)?.[1] ?? leave) as typeof leave;
      sendLater(send);
      leave('background');
      expect(send).toHaveBeenCalledTimes(1);
      jest.advanceTimersByTime(OFFER_WAITS_MS);
      expect(send).toHaveBeenCalledTimes(1);
    });
  });
});

describe('a new rating', () => {
  const Rating = ({ seen }: { seen: boolean }) => (useRatingNews(seen) ? <Dotted /> : null);
  const Dotted = () => {
    const { View } = jest.requireActual<typeof import('react-native')>('react-native');
    return <View testID="new-rating" />;
  };
  it('is news until the profile was looked at, not the ones from before', async () => {
    const first = await render(<Rating seen={false} />);
    expect(screen.queryByTestId('new-rating')).toBeNull();
    await first.unmount();
    mockRatings = 5;
    const again = await render(<Rating seen={false} />);
    expect(screen.getByTestId('new-rating')).toBeTruthy();
    await again.rerender(<Rating seen />);
    await again.rerender(<Rating seen={false} />);
    expect(screen.queryByTestId('new-rating')).toBeNull();
  });
});
