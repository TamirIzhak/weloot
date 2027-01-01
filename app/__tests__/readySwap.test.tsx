import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { ToastProvider } from '@/components';
import { ReadySwap } from '@/features/matches/ReadySwap';

const mockStart = jest.fn();
const mockReplace = jest.fn();
const mockPush = jest.fn();
let mockChat: object = { status: 'none', id: null };
let mockMatch: { loading: boolean; mine: unknown } = { loading: false, mine: null };
let mockListings: Record<string, unknown> = {};

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    useRouter: () => ({ push: mockPush, replace: mockReplace }),
    Redirect: ({ href }: { href: object }) => <Text testID="redirect">{JSON.stringify(href)}</Text>,
  };
});
jest.mock('@/features/listings/useListing', () => ({
  useListing: (id: string | undefined) =>
    id && mockListings[id] ? { status: 'ready', listing: mockListings[id] } : { status: 'missing' },
}));
jest.mock('@/features/matches/useSwapMatch', () => ({ useSwapMatchState: () => mockMatch }));
jest.mock('@/features/offers/offersApi', () => ({
  OfferError: class extends Error {},
  useChatAbout: () => mockChat,
  startConversation: (...args: unknown[]) => mockStart(...args),
}));
jest.mock('@/features/notifications/push', () => ({ registerForPush: jest.fn() }));
jest.mock('@/features/profile/usePublicProfile', () => ({
  usePublicProfile: () => ({ status: 'ready', profile: { username: 'Dan' } }),
}));
jest.mock('@/features/wantlist/useCovers', () => ({ useCovers: () => ({}) }));

const listing = (id: string, userId: string, gameTitle: string) => ({
  id,
  userId,
  igdbGameId: id.length,
  gameTitle,
  platform: 'ps5',
  condition: 'good',
  isForTrade: true,
  isForSale: false,
  photoPaths: [],
  hasPhotos: false,
  status: 'active',
  location: { areaName: 'Haifa', lat: 32.8, lng: 35 },
});
const show = (mineId?: string) =>
  render(
    <ToastProvider>
      <ReadySwap me="me" listingId="theirs" mineId={mineId} />
    </ToastProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockChat = { status: 'none', id: null };
  mockMatch = { loading: false, mine: null };
  mockListings = {
    mine: listing('mine', 'me', 'Returnal'),
    theirs: listing('theirs', 'dan', 'Elden Ring'),
  };
  mockStart.mockResolvedValue({ conversationId: 'c1', created: true });
});

it('sends nothing until it is approved, and then opens the chat', async () => {
  await show('mine');
  expect(screen.getByText(/Dan/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('ready-get'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/listings/[id]', params: { id: 'theirs' } });
  expect(mockStart).not.toHaveBeenCalled();
  await act(() => fireEvent.press(screen.getByTestId('ready-send')));
  expect(mockStart).toHaveBeenCalledWith({
    listingId: 'theirs',
    opener: 'offer',
    offer: { itemsFrom: ['mine'], itemsTo: ['theirs'], cashAgorot: 0 },
  });
  expect(mockReplace).toHaveBeenCalledWith({
    pathname: '/conversations/[id]',
    params: { id: 'c1' },
  });
});

it('finds my game by the match when it comes from a push', async () => {
  mockMatch = { loading: false, mine: mockListings.mine };
  await show();
  expect(screen.getByLabelText(/Returnal$/)).toBeTruthy();
});

it('goes to the chat when there is one, and to the game when the match is gone', async () => {
  mockChat = { status: 'offered', id: 'theirs_me' };
  const first = await show('mine');
  expect(screen.getByTestId('redirect')).toHaveTextContent(/conversations.*theirs_me/);
  await first.unmount();
  mockChat = { status: 'none', id: null };
  await show();
  expect(screen.getByTestId('redirect')).toHaveTextContent(/listings.*theirs/);
});
