import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '@/components';
import { useKeptDetails } from '@/features/listings/useGameDetails';
import { ListingDetailScreen } from '@/features/listings/ListingDetailScreen';
import { ListingMapScreen } from '@/features/listings/ListingMapScreen';
import { useListing } from '@/features/listings/useListing';
import { useBrowsingLocation } from '@/features/location/browsingLocation';
import { ReportScreen } from '@/features/safety/ReportScreen';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockRequireAuth = jest.fn();
const mockSubmit = jest.fn();
const mockOnSnapshot = jest.fn();
let mockAuthState: unknown = { status: 'signedOut' };
let mockProfile: unknown = { status: 'loading' };
let mockPhotos: string[] = [];

jest.mock('react-native-maps', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { __esModule: true, default: View, Marker: View, Circle: View, PROVIDER_GOOGLE: 'google' };
});
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: mockBack }),
}));
jest.mock('@/features/search/useViewer', () => ({
  useViewer: () => ({ excludedUserIds: [], pending: false, radiusKm: 25 }),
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
let mockConversation: object = { status: 'none', id: null };
jest.mock('@/features/offers/offersApi', () => ({
  useChatAbout: () => mockConversation,
  useActiveListingsOf: (uid?: string) => (uid ? mockMine : []),
}));
let mockMine: unknown[] = [];
let mockTheyWant: { gameTitle: string } | null = null;
jest.mock('@/features/matches/useSwapMatch', () => ({ useSwapMatch: () => mockTheyWant }));
jest.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => mockAuthState }));
jest.mock('@/features/auth/authGate', () => ({
  useRequireAuth: () => (reason: string, action: () => void) => mockRequireAuth(reason, action),
}));
jest.mock('@/features/profile/usePublicProfile', () => ({ usePublicProfile: () => mockProfile }));
jest.mock('@/features/listings/usePhotoUrls', () => ({ usePhotoUrls: () => mockPhotos }));
jest.mock('@/features/safety/reportApi', () => {
  class ReportError extends Error {
    reason: string;
    constructor(reason: string) {
      super(reason);
      this.reason = reason;
    }
  }
  return { ReportError, submitReport: (...args: unknown[]) => mockSubmit(...args) };
});
const mockDetails = jest.fn();
const mockCallDetails = jest.fn();
jest.mock('@react-native-firebase/app', () => ({ getApp: () => ({}) }));
jest.mock('@react-native-firebase/functions', () => ({
  getFunctions: () => ({}),
  httpsCallable: () => (input: unknown) => mockCallDetails(input),
}));
jest.mock('@react-native-firebase/firestore', () => ({
  getDoc: async (path: string) => ({ data: () => mockDetails(path) }),
  getFirestore: () => ({}),
  doc: (_db: unknown, ...segments: string[]) => segments.join('/'),
  onSnapshot: (...args: unknown[]) => mockOnSnapshot(...args),
}));

const at = (ms: number) => ({ toMillis: () => ms });
const LISTING = {
  userId: 'owner',
  igdbGameId: 119133,
  platform: 'ps5',
  gameTitle: 'Elden Ring',
  coverImageId: 'co4jni',
  condition: 'like_new',
  hasCase: true,
  notes: 'Includes the map',
  isForTrade: true,
  isForSale: true,
  askingPriceAgorot: 15000,
  photoPaths: [],
  hasPhotos: false,
  status: 'active',
  location: { lat: 32.08, lng: 34.78, geohash: 'sv8wr', areaName: 'Tel Aviv-Yafo', cityId: '5000' },
  createdAt: at(Date.UTC(2026, 9, 20)),
  updatedAt: at(Date.UTC(2026, 9, 20)),
};
const PROFILE = {
  status: 'ready',
  profile: {
    username: 'gamer_dan',
    usernameLower: 'gamer_dan',
    ratingAvg: 4.75,
    ratingCount: 12,
    completedTrades: 9,
    createdAt: at(Date.UTC(2026, 2, 3)),
    updatedAt: at(Date.UTC(2026, 2, 3)),
  },
};

/** Feeds `useListing` a snapshot (or an error) through the Firestore mock. */
function listingDoc(data: Record<string, unknown> | null) {
  mockOnSnapshot.mockImplementation((_ref, onNext: (s: unknown) => void) => {
    onNext({ exists: () => data !== null, data: () => data });
    return () => undefined;
  });
}

const SAFE_AREA = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
const renderScreen = (ui: ReactElement) =>
  render(
    <SafeAreaProvider initialMetrics={SAFE_AREA}>
      <ToastProvider>{ui}</ToastProvider>
    </SafeAreaProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockWanted = new Set();
  mockMarked = new Set();
  mockTheyWant = null;
  mockConversation = { status: 'none', id: null };
  mockAuthState = { status: 'signedOut' };
  mockProfile = PROFILE;
  mockPhotos = [];
  useBrowsingLocation.setState({ location: null });
  listingDoc(LISTING);
  mockDetails.mockReturnValue(undefined);
  mockCallDetails.mockRejectedValue(new Error('offline'));
});

describe('useListing', () => {
  it('treats a listing it may not read (paused or closed by someone else) as gone', async () => {
    mockOnSnapshot.mockImplementation((_ref, _next, onError: (e: unknown) => void) => {
      onError({ code: 'firestore/permission-denied' });
      return () => undefined;
    });
    const { result } = await renderHook(() => useListing('l1'));
    expect(result.current).toEqual({ status: 'missing' });
  });

  it('reports other failures as errors', async () => {
    mockOnSnapshot.mockImplementation((_ref, _next, onError: (e: unknown) => void) => {
      onError({ code: 'firestore/unavailable' });
      return () => undefined;
    });
    const { result } = await renderHook(() => useListing('l1'));
    expect(result.current).toEqual({ status: 'error' });
  });
});

describe('ListingDetailScreen', () => {
  it('says which of my games they want, only when this one can be swapped', async () => {
    mockAuthState = { status: 'signedIn', user: { uid: 'me' } };
    mockTheyWant = { gameTitle: 'Zelda' };
    const view = await renderScreen(<ListingDetailScreen listingId="l1" />);
    expect(screen.getByText('Wants your Zelda')).toBeTruthy();
    await view.unmount();

    listingDoc({ ...LISTING, isForTrade: false });
    await renderScreen(<ListingDetailScreen listingId="l1" />);
    expect(screen.queryByTestId('listing-match')).toBeNull();
  });

  it('shows what the owner wants for it, and tells a viewer who has it (#173)', async () => {
    const wants = [{ igdbGameId: 7, platform: 'ps5', gameTitle: 'Returnal' }];
    listingDoc({ ...LISTING, swapFor: wants, openToOffers: false });
    const view = await renderScreen(<ListingDetailScreen listingId="l1" />);
    expect(screen.getByTestId('listing-swap-for')).toHaveTextContent(/Returnal.*Only these games/);
    expect(screen.queryByTestId('listing-match')).toBeNull();
    await view.unmount();

    mockAuthState = { status: 'signedIn', user: { uid: 'me' } };
    mockMine = [
      { ...LISTING, id: 'm1', userId: 'me', igdbGameId: 7, platform: 'ps4', gameTitle: 'Returnal' },
      { ...LISTING, id: 'm2', userId: 'me', igdbGameId: 7, gameTitle: 'Returnal' },
    ];
    listingDoc({ ...LISTING, swapFor: wants });
    await renderScreen(<ListingDetailScreen listingId="l1" />);
    expect(screen.getByTestId('listing-swap-for')).toHaveTextContent(/Open to other offers too/);
    expect(screen.getByText('You have what they want')).toBeTruthy();
    expect(screen.getByText('Wants your Returnal')).toBeTruthy();
    mockMine = [];
  });

  it('says a swap is open to offers when no game is asked for', async () => {
    await renderScreen(<ListingDetailScreen listingId="l1" />);
    expect(screen.getByText('Open to offers')).toBeTruthy();
  });

  it('shows a guest everything the listing holds', async () => {
    useBrowsingLocation.setState({
      location: { source: 'city', lat: 32.79, lng: 34.99, cityId: '4000' },
    });
    await renderScreen(<ListingDetailScreen listingId="l1" />);
    expect(screen.getByText('Elden Ring')).toBeTruthy();
    expect(screen.getByText('PS5')).toBeTruthy();
    expect(screen.getByTestId('listing-offer')).toHaveTextContent(/₪150.*or swap/);
    expect(screen.getByText('Like new')).toBeTruthy();
    expect(screen.getByText('Original case included')).toBeTruthy();
    expect(screen.getByTestId('listing-place')).toHaveTextContent(/^Tel Aviv.* · ~\d+ km/);
    expect(screen.getByText(/^Tel Aviv/)).toBeTruthy();
    expect(screen.getByTestId('listing-notes').props.children).toBe('Includes the map');
    expect(screen.getByTestId('listing-cover')).toBeTruthy();
    expect(screen.getByTestId('soft-cover')).toBeTruthy();
  });

  describe('about the game (#128)', () => {
    const DETAILS = {
      ageRating: { system: 'PEGI', label: '16', minAge: 16 },
      summary: 'Rise, Tarnished. '.repeat(20).trim(),
    };

    beforeEach(() => useKeptDetails.setState({ kept: [] }));

    it('reads nothing for a game opened before', async () => {
      const details = { summary: 'Known already.' };
      useKeptDetails.setState({ kept: [{ id: 119133, at: Date.now(), details }] });
      await renderScreen(<ListingDetailScreen listingId="l1" />);
      expect(screen.getByText('Known already.')).toBeTruthy();
      expect(mockDetails).not.toHaveBeenCalledWith('gameDetails/119133');
    });

    it('shows the age and the description from the saved copy, folded until asked', async () => {
      mockDetails.mockReturnValue({ ...DETAILS, loadedAt: at(Date.now()) });
      await renderScreen(<ListingDetailScreen listingId="l1" />);
      expect(await screen.findByLabelText(/^Age 16\+: .*PEGI 16/)).toBeTruthy();
      expect(mockDetails).toHaveBeenCalledWith('gameDetails/119133');
      expect(mockCallDetails).not.toHaveBeenCalled();
      expect(screen.getByText(DETAILS.summary).props.numberOfLines).toBe(4);
      await fireEvent.press(screen.getByTestId('listing-about-more'));
      expect(screen.getByText(DETAILS.summary).props.numberOfLines).toBeUndefined();
      expect(screen.getByText('Read less')).toBeTruthy();
    });

    it('asks the server the first time, and leaves out what a game does not have', async () => {
      mockCallDetails.mockResolvedValue({ data: { summary: 'A short one.' } });
      await renderScreen(<ListingDetailScreen listingId="l1" />);
      expect(await screen.findByText('A short one.')).toBeTruthy();
      expect(mockCallDetails).toHaveBeenCalledWith({ igdbGameId: 119133 });
      expect(screen.queryByTestId('listing-age')).toBeNull();
      expect(screen.queryByTestId('listing-about-more')).toBeNull();
    });

    it('shows the page without them when they cannot be loaded', async () => {
      await renderScreen(<ListingDetailScreen listingId="l1" />);
      await act(async () => undefined);
      expect(screen.getByTestId('listing-detail')).toBeTruthy();
      expect(screen.queryByTestId('listing-about')).toBeNull();
    });
  });

  it('shows the owner’s real trust signals', async () => {
    await renderScreen(<ListingDetailScreen listingId="l1" />);
    expect(screen.getByText(/gamer_dan/)).toBeTruthy();
    expect(screen.getByText('★ 4.8 (12 ratings)')).toBeTruthy();
    expect(screen.getByText('Completed swaps: 9 · Member since March 2026')).toBeTruthy();

    mockProfile = { ...PROFILE, profile: { ...PROFILE.profile, ratingCount: 0, ratingAvg: 0 } };
    await renderScreen(<ListingDetailScreen listingId="l1" />);
    expect(screen.getByText('No ratings yet')).toBeTruthy();
  });

  it('shows the owner’s photos instead of the cover when there are some', async () => {
    mockPhotos = ['https://example.test/0.jpg', 'https://example.test/1.jpg'];
    listingDoc({
      ...LISTING,
      hasPhotos: true,
      photoPaths: ['listings/l1/0.jpg', 'listings/l1/1.jpg'],
    });
    await renderScreen(<ListingDetailScreen listingId="l1" />);
    expect(screen.getByTestId('listing-gallery')).toBeTruthy();
    // Two photos, then the cover; the others load on the first swipe.
    expect(screen.getByTestId('photo-dots').children).toHaveLength(3);
    expect(screen.queryByLabelText('Photo 2 of 3')).toBeNull();
    expect(screen.queryByTestId('photo-viewer')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Photo 1 of 3'));
    expect(screen.getByTestId('photo-viewer')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('photo-viewer-close'));
    expect(screen.queryByTestId('photo-viewer')).toBeNull();
    expect(screen.getByText('Real photos')).toBeTruthy();
  });

  it('adds the game, on this console, to the want list', async () => {
    await renderScreen(<ListingDetailScreen listingId="l1" />);
    expect(screen.getByText('Want it')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('listing-want'));
    expect(mockToggleWant).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'l1', igdbGameId: 119133, platform: 'ps5' }),
    );
    // Another copy of the game was marked: this one says so in words, unmarked (#260).
    mockWanted = new Set(['119133_ps5']);
    const other = await renderScreen(<ListingDetailScreen listingId="l1" />);
    expect(screen.getAllByText('Want it').length).toBeGreaterThan(0);
    expect(screen.getByTestId('listing-game-wanted')).toBeTruthy();
    await other.unmount();
    mockMarked = new Set(['l1']);
    await renderScreen(<ListingDetailScreen listingId="l1" />);
    expect(screen.queryByTestId('listing-game-wanted')).toBeNull();
    expect(screen.getByText('Wanted')).toBeTruthy();
  });

  it('offers Make an offer and Ask a question behind sign-in, then Open chat once a conversation exists', async () => {
    await renderScreen(<ListingDetailScreen listingId="l1" />);
    await fireEvent.press(screen.getByTestId('listing-make-offer'));
    expect(mockRequireAuth).toHaveBeenCalledWith('offer', expect.any(Function));
    (mockRequireAuth.mock.calls[0] as [string, () => void])[1]();
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/offer/[listingId]',
      params: { listingId: 'l1' },
    });
    await fireEvent.press(screen.getByTestId('listing-ask'));
    expect(mockRequireAuth).toHaveBeenLastCalledWith('question', expect.any(Function));

    // A question was asked: the chat instead of another question, and an offer still fits.
    mockConversation = { status: 'talked', id: 'l1_me' };
    const talked = await renderScreen(<ListingDetailScreen listingId="l1" />);
    expect(screen.getByTestId('listing-make-offer')).toBeTruthy();
    expect(screen.getByTestId('listing-ask').props.accessibilityLabel).toBe('Open chat');
    await talked.unmount();

    mockConversation = { status: 'offered', id: 'l1_me' };
    await renderScreen(<ListingDetailScreen listingId="l1" />);
    expect(screen.queryByTestId('listing-make-offer')).toBeNull();
    await fireEvent.press(screen.getByTestId('listing-open-chat'));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/conversations/[id]',
      params: { id: 'l1_me' },
    });
  });

  it('shares the listing from the game page (#50)', async () => {
    const { shareListing } = jest.requireMock('@/features/share/share') as {
      shareListing: jest.Mock;
    };
    await renderScreen(<ListingDetailScreen listingId="l1" />);
    await fireEvent.press(screen.getByTestId('listing-share'));
    expect(shareListing).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'l1', gameTitle: 'Elden Ring' }),
      expect.any(Function),
      'game_page',
    );
    const text = (
      shareListing.mock.calls[0] as [unknown, (v: Record<string, string>) => string]
    )[1];
    expect(text({ game: 'Elden Ring', platform: 'PS5', link: 'L' })).toBe(
      'Elden Ring (PS5) is up for grabs on WeLoot: L',
    );
  });

  it('asks a guest to sign in before reporting, then opens the report', async () => {
    await renderScreen(<ListingDetailScreen listingId="l1" />);
    await fireEvent.press(screen.getByTestId('listing-report'));
    expect(mockRequireAuth).toHaveBeenCalledWith('report', expect.any(Function));
    const [, action] = mockRequireAuth.mock.calls[0] as [string, () => void];
    action();
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/listings/[id]/report',
      params: { id: 'l1' },
    });
  });

  it('lets the owner manage it instead of reporting it, in any status', async () => {
    mockAuthState = { status: 'signedIn', user: { uid: 'owner' } };
    listingDoc({ ...LISTING, status: 'paused' });
    await renderScreen(<ListingDetailScreen listingId="l1" />);
    expect(screen.getByTestId('listing-own')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('listing-edit'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/listings/[id]/edit',
      params: { id: 'l1' },
    });
    expect(screen.queryByTestId('listing-report')).toBeNull();
    expect(screen.queryByTestId('listing-want')).toBeNull();
    expect(screen.queryByTestId('listing-make-offer')).toBeNull();
    expect(screen.getByText('Paused')).toBeTruthy();
  });

  it('says a listing is gone when it is, or when someone else’s is no longer active', async () => {
    listingDoc(null);
    await renderScreen(<ListingDetailScreen listingId="l1" />);
    expect(screen.getByTestId('listing-gone')).toBeTruthy();

    listingDoc({ ...LISTING, status: 'traded' });
    await renderScreen(<ListingDetailScreen listingId="l1" />);
    expect(screen.getByTestId('listing-gone')).toBeTruthy();
    await fireEvent.press(screen.getByText('Search for other listings'));
    expect(mockReplace).toHaveBeenCalledWith('/search');
  });
});

describe('ReportScreen', () => {
  it('sends a reason and trimmed details, then closes', async () => {
    mockSubmit.mockResolvedValue(undefined);
    const onDone = jest.fn();
    await renderScreen(<ReportScreen targetType="listing" targetId="l1" onDone={onDone} />);
    expect(screen.queryByTestId('report-reason-swap_didnt_happen')).toBeNull();
    await fireEvent.press(screen.getByTestId('report-reason-scam'));
    await fireEvent.changeText(screen.getByTestId('report-details'), '  Wanted payment first ');
    await fireEvent.press(screen.getByTestId('report-send'));
    expect(mockSubmit).toHaveBeenCalledWith({
      targetType: 'listing',
      targetId: 'l1',
      reason: 'scam',
      details: 'Wanted payment first',
    });
    expect(onDone).toHaveBeenCalled();
    expect(screen.getByText('Thanks. We’ll look into it.')).toBeTruthy();
  });

  it('needs a reason, and explains a refusal', async () => {
    const { ReportError } = jest.requireMock('@/features/safety/reportApi') as {
      ReportError: new (reason: string) => Error;
    };
    mockSubmit.mockRejectedValue(new ReportError('rateLimited'));
    const onDone = jest.fn();
    await renderScreen(<ReportScreen targetType="listing" targetId="l1" onDone={onDone} />);
    await fireEvent.press(screen.getByTestId('report-send'));
    expect(mockSubmit).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('report-reason-spam'));
    await act(async () => {
      await fireEvent.press(screen.getByTestId('report-send'));
    });
    expect(onDone).not.toHaveBeenCalled();
    expect(screen.getByText(/sent a lot of reports today/)).toBeTruthy();
  });
});

describe('ListingMapScreen', () => {
  it('shows the area and the viewer, and says it is not an address', async () => {
    const view = await renderScreen(<ListingMapScreen listingId="l1" />);
    expect(screen.getAllByTestId(/^map-game-/)).toHaveLength(1);
    expect(screen.queryByTestId('map-you')).toBeNull();
    await view.unmount();

    useBrowsingLocation.setState({
      location: { source: 'city', lat: 32.79, lng: 34.99, cityId: '4000' },
    });
    await renderScreen(<ListingMapScreen listingId="l1" />);
    expect(screen.getByTestId('map-you')).toBeTruthy();
    expect(screen.getByText(/^Tel Aviv.* · ~\d+ km$/)).toBeTruthy();
    expect(screen.getByText(/not an address/)).toBeTruthy();
  });

  it('shows only this game, and going to it goes back', async () => {
    useBrowsingLocation.setState({ location: null });
    await renderScreen(<ListingMapScreen listingId="l1" />);
    const [only, ...others] = screen.getAllByTestId(/^map-game-/);
    expect(others).toEqual([]);
    await act(async () =>
      (only as unknown as { props: { onPress: (e: object) => void } }).props.onPress({
        stopPropagation: () => undefined,
      }),
    );
    expect(mockBack).toHaveBeenCalled();
  });
});
