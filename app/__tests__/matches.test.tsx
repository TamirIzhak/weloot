import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '@/components';
import { gameAt, landsOn, placeOf } from '@/features/matches/Wheel';
import { OFFER_WAITS_MS } from '@/features/matches/laterOffer';
import { MatchesScreen } from '@/features/matches/MatchesScreen';
import { useSwapChoices } from '@/features/matches/openSwaps';
import { useTradePair } from '@/features/matches/tradePair';
import { useNews } from '@/features/news/news';
import { useRatingNews } from '@/features/news/useRatingNews';

const mockStart = jest.fn();
const mockPush = jest.fn();
const mockSearch = jest.fn();
let mockMatches: Record<string, unknown>[] | null = [];
let mockListings: Record<string, unknown>[] = [];
let mockHits: unknown[] = [];
let mockChats: unknown[] = [];
let mockRatings = 4;

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useIsFocused: () => true,
}));
jest.mock('@react-native-firebase/firestore', () => ({
  getFirestore: jest.fn(),
  collection: jest.fn(),
  where: jest.fn(),
  orderBy: jest.fn(),
  limit: jest.fn(),
  query: jest.fn(),
  onSnapshot: (_query: unknown, next: (snapshot: unknown) => void) => {
    if (mockMatches)
      next({ docs: mockMatches.map(({ id, ...data }) => ({ id, data: () => data })) });
    return () => undefined;
  },
}));
jest.mock('@/features/home/homeData', () => ({
  useListingsByIds: (ids: string[]) => ({
    status: 'ready',
    value: mockListings.filter((listing) => ids.includes(listing.id as string)),
  }),
}));
jest.mock('@/features/search/useListingSearch', () => ({
  useListingSearch: (params: unknown) => {
    mockSearch(params);
    return params ? { status: 'ready', hits: mockHits } : { status: 'loading' };
  },
}));
jest.mock('@/features/search/useViewer', () => ({
  useViewer: () => ({ uid: 'me', excludedUserIds: ['me'], radiusKm: 30, pending: false }),
}));
jest.mock('@/features/wantlist/useCovers', () => ({ useCovers: () => ({}) }));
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

const at = { toMillis: () => 1, toDate: () => new Date(1) };
const listing = (id: string, userId: string, gameTitle: string, more: object = {}) => ({
  id,
  userId,
  igdbGameId: [...id].reduce((sum, c) => sum * 31 + c.charCodeAt(0), 7) % 99991,
  gameTitle,
  platform: 'ps5',
  condition: 'good',
  isForTrade: true,
  isForSale: false,
  photoPaths: [],
  hasPhotos: false,
  status: 'active',
  location: { areaName: 'Haifa', lat: 32.8, lng: 35 },
  ...more,
});
const match = (id: string, mine: string[], theirs: string[] = []) => ({
  id,
  theirListingIds: theirs,
  myListingIds: mine,
  perfect: theirs.length > 0,
  swap: true,
  score: 1,
  distanceKm: 3,
  updatedAt: at,
});
const hit = (id: string, userId: string, gameTitle: string) => ({
  ...listing(id, userId, gameTitle),
  objectID: id,
  areaName: 'Haifa',
  _geoloc: { lat: 32.8, lng: 35 },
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
const open = async () => {
  await render(page());
  const view = screen.queryByTestId('trade-window');
  if (view)
    await fireEvent(view, 'layout', { nativeEvent: { layout: { width: 390, height: 680 } } });
};
const tap = (id: string) => fireEvent.press(screen.getByTestId(id));
const wait = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });
/** The covers cross first. */
const offer = async () => {
  await tap('swap-offer');
  await wait(1000);
};
const chosen = () =>
  screen
    .getAllByRole('button', { selected: true })
    .map((card) => String(card.props.accessibilityLabel));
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
  mockListings = [
    listing('mine1', 'me', 'Returnal'),
    listing('mine2', 'me', 'Hades'),
    listing('a', 'dan', 'Elden Ring'),
  ];
  // Dan has what I want for Returnal; Noa wants Hades, and lists something I didn't ask for.
  mockMatches = [match('dan', ['mine1'], ['a']), match('noa', ['mine2'])];
  mockHits = [hit('b', 'noa', 'Zelda'), hit('c', 'dan', 'Mario Kart')];
  mockChats = [];
  useSwapChoices.setState({ offered: [] });
  useTradePair.setState({ give: null, get: null });
  useNews.setState({ ready: true, noticed: {} });
});
afterEach(() => jest.useRealTimers());

describe('the trade window', () => {
  it('starts with a perfect match, whose it is, and has what else they list after it', async () => {
    await open();
    expect(chosen()).toEqual(['Returnal', 'Elden Ring']);
    expect(screen.getByTestId('trade-perfect')).toBeTruthy();
    expect(screen.getByText(/Dan.* · 3 km/)).toBeTruthy();
    expect(useNews.getState().noticed.me?.swaps).toEqual(['a:mine1']);
    await tap('get-c');
    expect(chosen()).toEqual(['Returnal', 'Mario Kart']);
    expect(screen.getByTestId('trade-other')).toBeTruthy();
  });

  it('shows what another game of mine gets', async () => {
    await open();
    await tap('give-mine2');
    expect(chosen()).toEqual(['Hades', 'Zelda']);
  });

  it('asks for what they all list in one search', async () => {
    await open();
    const searches = new Set(
      mockSearch.mock.calls.flatMap(([params]) => (params ? [JSON.stringify(params)] : [])),
    );
    expect(searches.size).toBe(1);
    expect(mockSearch).toHaveBeenLastCalledWith(
      expect.objectContaining({ filters: { swapWithUserIds: ['dan', 'noa'] }, perPage: 100 }),
    );
  });

  it('opens the page of the chosen game', async () => {
    await open();
    await tap('get-a');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/listings/[id]', params: { id: 'a' } });
  });

  it('opens on the pair chosen elsewhere', async () => {
    useTradePair.setState({ give: 'mine1', get: 'c' });
    await open();
    expect(chosen()).toEqual(['Returnal', 'Mario Kart']);
  });

  it('sends the offer after a moment, and goes on to the next swap', async () => {
    await open();
    await offer();
    expect(chosen()).not.toContain('Elden Ring');
    await wait(OFFER_WAITS_MS - 1200);
    expect(mockStart).not.toHaveBeenCalled();
    await wait(1300);
    expect(mockStart).toHaveBeenCalledWith(OFFER);
    expect(screen.getByText('Offer sent')).toBeTruthy();
    await tap('toast-action');
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/conversations/[id]',
      params: { id: 'c1' },
    });
  });

  it('does not send an offer that was taken back, and shows it again', async () => {
    await open();
    await offer();
    await tap('toast-action');
    expect(chosen()).toEqual(['Returnal', 'Elden Ring']);
    await wait(OFFER_WAITS_MS * 2);
    expect(mockStart).not.toHaveBeenCalled();
  });

  it('brings the swap back when the offer failed, and can try again', async () => {
    mockStart.mockRejectedValueOnce(new Error('offline'));
    await open();
    await offer();
    await wait(OFFER_WAITS_MS);
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(mockStart).toHaveBeenCalledTimes(2);
  });

  it('leaves out swaps that are already talked about, from either side', async () => {
    mockChats = [
      { about: ['a'], open: {}, participants: ['me', 'dan'] },
      { about: ['mine2'], open: {}, participants: ['me', 'noa'] },
    ];
    await open();
    expect(chosen()).toEqual(['Returnal', 'Mario Kart']);
    expect(screen.queryByTestId('give-mine2')).toBeNull();
  });

  it('says so when there are none, and leads to adding games', async () => {
    mockMatches = [];
    await open();
    await fireEvent.press(screen.getByRole('button'));
    expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/add' }));
  });

  it('draws only what is around the chosen game of hundreds, and finds the others by name', async () => {
    const ids = Array.from({ length: 50 }, (_, i) => `m${i}`);
    mockListings = ids.map((id, i) =>
      listing(id, 'me', `Game ${i}`, i % 2 ? { platform: 'switch' } : {}),
    );
    mockMatches = ids.map((id, i) => match(`p${i}`, [id]));
    mockHits = ids.map((id, i) => hit(`t${id}`, `p${i}`, `Theirs ${i}`));
    await open();
    expect(screen.getAllByTestId(/^give-m/).length).toBeLessThanOrEqual(9);
    await tap('give-all');
    await fireEvent.changeText(screen.getByTestId('all-search'), 'game 37');
    await tap('all-m37');
    expect(chosen()).toEqual(['Game 37', 'Theirs 37']);
    expect(screen.getAllByTestId(/^give-m/).length).toBeLessThanOrEqual(9);
  });
});

it('ends a swipe a few games on at most, and never past the ends', () => {
  expect(landsOn(10, 2.4, 1000)).toBe(12);
  expect(landsOn(10, 90, 1000)).toBe(22);
  expect(landsOn(1, -3, 1000)).toBe(0);
  expect(landsOn(8, 3, 10)).toBe(9);
});

it('goes round from the last game to the first, the short way', () => {
  expect(landsOn(0, -2)).toBe(-2);
  expect(gameAt(-2, 10)).toBe(8);
  expect(gameAt(23, 10)).toBe(3);
  expect(placeOf(8, 0, 10, true)).toBe(-2);
  expect(placeOf(1, 19, 10, true)).toBe(21);
  expect(placeOf(3, 0, 4, false)).toBe(3);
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
