import { act, render, screen } from '@testing-library/react-native';

import QuickMatchPage from '@/app/quick-match';
import { useNews } from '@/features/news/news';

jest.mock('expo-router', () => ({
  Redirect: () => null,
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({}),
}));
jest.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ status: 'signedIn', user: { uid: 'me' } }),
}));
jest.mock('@/features/quickMatch/QuickMatchScreen', () => ({ QuickMatchScreen: () => null }));

it('takes its dot off when it opens, and can be left (#222: leaving crashed the app)', async () => {
  const warned = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  useNews.setState({ quickMatch: false });
  await render(<QuickMatchPage />);
  expect(useNews.getState().quickMatch).toBe(true);
  await screen.unmount();
  expect(warned).not.toHaveBeenCalled();
  warned.mockRestore();
});

it('gives nothing back from its actions: an effect may return only a function', async () => {
  const { noticeQuickMatch, setHome, addFresh, openFresh, noticeRatings } = useNews.getState();
  await act(async () => {
    expect(noticeQuickMatch()).toBeUndefined();
    expect(setHome(false)).toBeUndefined();
    expect(addFresh([])).toBeUndefined();
    expect(openFresh('x')).toBeUndefined();
    expect(noticeRatings('me', 1)).toBeUndefined();
  });
});
