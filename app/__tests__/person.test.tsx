import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { ToastProvider } from '@/components';
import { PersonLink } from '@/features/profile/PersonLink';
import { PersonScreen } from '@/features/profile/PersonScreen';

const mockPush = jest.fn();
let mockHeader: (() => ReactNode) | undefined;
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  Stack: {
    Screen: ({ options }: { options: { headerRight?: () => ReactNode } }) => {
      mockHeader = options.headerRight;
      return options.headerRight?.() ?? null;
    },
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
let mockViewer: { uid: string | undefined; excludedUserIds: string[] };
jest.mock('@/features/search/useViewer', () => ({ useViewer: () => mockViewer }));
let mockProfile: object;
jest.mock('@/features/profile/usePublicProfile', () => ({ usePublicProfile: () => mockProfile }));
jest.mock('@/features/safety/blockApi', () => ({ setBlocked: jest.fn() }));
jest.mock('@/features/wantlist/useWantButton', () => ({ useWantButton: () => () => null }));
const mockSearch = jest.fn();
jest.mock('@/features/search/useListingSearch', () => ({
  useListingSearch: (params: unknown) => mockSearch(params),
}));

const at = { toMillis: () => 1_700_000_000_000 };
const hit = (i: number) => ({
  objectID: `l${i}`,
  userId: 'dana',
  igdbGameId: i + 1,
  gameTitle: `Game ${i}`,
  platform: 'ps5',
  condition: 'good',
  isForTrade: true,
  isForSale: false,
  hasPhotos: false,
  areaName: 'Haifa',
  _geoloc: { lat: 32.79, lng: 34.99 },
  genres: [],
  createdAtMs: 1,
});
const found = (count: number, more: object = {}) =>
  mockSearch.mockReturnValue({
    status: 'ready',
    hits: Array.from({ length: count }, (_, i) => hit(i)),
    hasMore: false,
    loadingMore: false,
    ...more,
  });
const show = () =>
  render(
    <ToastProvider>
      <PersonScreen uid="dana" />
    </ToastProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockViewer = { uid: 'me', excludedUserIds: ['me'] };
  mockProfile = {
    status: 'ready',
    profile: {
      username: 'dana',
      ratingAvg: 4.5,
      ratingCount: 6,
      completedTrades: 12,
      createdAt: at,
      updatedAt: at,
    },
  };
  found(2);
});

it('shows who they are and the games they have listed, from a guest’s phone too', async () => {
  mockViewer = { uid: undefined, excludedUserIds: [] };
  await show();
  expect(screen.getByText('dana')).toBeTruthy();
  expect(screen.getByText('12')).toBeTruthy();
  expect(mockSearch.mock.calls[0]?.[0]).toMatchObject({ filters: { userIds: ['dana'] } });
  // Reporting and blocking need an account.
  expect(mockHeader).toBeUndefined();
  await fireEvent.press(screen.getByTestId('listing-tile-l1'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/listings/[id]', params: { id: 'l1' } });
});

it('draws only the start of a very large collection, and asks for more at its end', async () => {
  const loadMore = jest.fn();
  found(1000, { hasMore: true, loadMore });
  await show();
  expect(screen.getAllByTestId(/^listing-tile-/).length).toBeLessThan(60);
  await fireEvent(screen.getByTestId('person-games'), 'endReached');
  expect(loadMore).toHaveBeenCalled();
});

it('says so without games', async () => {
  found(0);
  await show();
  expect(screen.getByTestId('person-no-games')).toBeTruthy();
});

it('can report or block them, and shows no games of who is blocked', async () => {
  const view = await show();
  await fireEvent.press(screen.getByTestId('person-menu'));
  await fireEvent.press(screen.getByTestId('chat-report'));
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/report',
    params: expect.objectContaining({ targetType: 'user', targetId: 'dana' }),
  });
  await view.unmount();
  mockViewer = { uid: 'me', excludedUserIds: ['me', 'dana'] };
  await show();
  expect(screen.queryByTestId('person-games')).toBeNull();
  expect(screen.getByTestId('person-header')).toBeTruthy();
});

it('has no menu on one’s own page', async () => {
  mockViewer = { uid: 'dana', excludedUserIds: ['dana'] };
  await show();
  expect(mockHeader).toBeUndefined();
  expect(screen.getByTestId('person-games')).toBeTruthy();
});

it('opens from anyone’s picture and name', async () => {
  await render(<PersonLink uid="dana" />);
  await fireEvent.press(screen.getByTestId('person-dana'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/people/[id]', params: { id: 'dana' } });
});
