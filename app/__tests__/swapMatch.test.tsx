import { renderHook, waitFor } from '@testing-library/react-native';

import { useSwapMatch } from '@/features/matches/useSwapMatch';

const mockMine = { id: 'mine1', gameTitle: 'My Game' };
let mockMatch: Record<string, unknown> | undefined;
jest.mock('@react-native-firebase/firestore', () => ({
  getFirestore: () => ({}),
  doc: (_db: unknown, path: string) => path,
  onSnapshot: (_path: string, onNext: (s: unknown) => void) => {
    onNext({ data: () => mockMatch });
    return () => undefined;
  },
}));
jest.mock('@/features/home/homeData', () => ({
  useListingsByIds: (ids: string[]) => ({
    status: 'ready',
    value: ids.includes('mine1') ? [mockMine] : [],
  }),
}));

beforeEach(() => {
  mockMatch = {
    theirListingIds: ['wanted'],
    myListingIds: ['mine1'],
    perfect: true,
    score: 100,
    updatedAt: { toMillis: () => 1 },
  };
});

const matchOf = async (listingId?: string) =>
  (await renderHook(() => useSwapMatch('me', 'bob', listingId))).result;

it('is a perfect match on the page of the game I want', async () => {
  const result = await matchOf('wanted');
  await waitFor(() => expect(result.current).toBe(mockMine));
});

it('is not one on another game of the same person', async () => {
  expect((await matchOf('unwanted')).current).toBeNull();
});

it('tells what to offer the person, whichever game it is about', async () => {
  const result = await matchOf();
  await waitFor(() => expect(result.current).toBe(mockMine));
});

it('needs both sides', async () => {
  mockMatch = { ...mockMatch, perfect: false };
  expect((await matchOf('wanted')).current).toBeNull();
});
