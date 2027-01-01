import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import MySection from '@/app/me/[section]';

const mockSetParams = jest.fn();
const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
let mockOptions: { title?: string; headerTitle?: () => ReactNode } = {};
jest.mock('expo-router', () => ({
  Redirect: () => null,
  Stack: {
    Screen: ({ options }: { options: typeof mockOptions }) => {
      mockOptions = options;
      return null;
    },
  },
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ setParams: mockSetParams, push: mockPush }),
}));
jest.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ status: 'signedIn', user: { uid: 'me' } }),
}));
const mockList = (name: string) => {
  const { Text } = jest.requireActual('react-native') as typeof import('react-native');
  return <Text>{name}</Text>;
};
jest.mock('@/features/alerts/AlertsScreen', () => ({ AlertsScreen: () => mockList('alerts') }));
jest.mock('@/features/library/LibraryScreen', () => ({
  LibraryScreen: ({ managing }: { managing?: string }) => mockList(`library ${managing ?? ''}`),
}));
jest.mock('@/features/wantlist/WantlistScreen', () => ({
  WantlistScreen: () => mockList('wanted list'),
}));

jest.mock('@/features/library/useStashCounts', () => ({
  useStashCounts: () => ({ library: 4, wantlist: null }),
}));
jest.mock('@/navigation/TabBar', () => ({
  StashBar: () => mockList('bar'),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

describe('the stash', () => {
  it('has both lists as tabs, under the chest', async () => {
    mockParams = { section: 'wantlist' };
    await render(<MySection />);
    expect(screen.getByText('wanted list')).toBeTruthy();
    expect(screen.getByText('bar')).toBeTruthy();
    // The plus adds to the list on screen.
    await fireEvent.press(screen.getByTestId('stash-add'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/add',
      params: { to: 'wantlist', from: 'stash' },
    });
    // How many, once it's known.
    expect(screen.getByText('My library (4)')).toBeTruthy();
    expect(screen.getByText('Wanted')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('games-tab-library'));
    expect(mockSetParams).toHaveBeenCalledWith({ section: 'library' });
    // The navigator calls this on its own, outside the page: a component with hooks there crashed.
    const title = mockOptions.headerTitle?.();
    await render(<>{title}</>);
    expect(screen.getByText('The stash')).toBeTruthy();
  });

  it('has the other list ready beside the open one, hidden from screen readers', async () => {
    jest.useFakeTimers();
    mockParams = { section: 'wantlist' };
    await render(<MySection />);
    expect(screen.queryByText(/^library/, { includeHiddenElements: true })).toBeNull();
    await act(async () => jest.advanceTimersByTime(400));
    expect(screen.getByText(/^library/, { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText(/^library/, { includeHiddenElements: false })).toBeNull();
    jest.useRealTimers();
  });

  it('opens the library on the listing to manage', async () => {
    mockParams = { section: 'library', manage: 'l1' };
    await render(<MySection />);
    expect(screen.getByText('library l1')).toBeTruthy();
  });

  it('keeps Alerts apart', async () => {
    mockParams = { section: 'alerts' };
    await render(<MySection />);
    expect(screen.queryByTestId('games-tab-library')).toBeNull();
    expect(mockOptions.title).toBe('Alerts');
  });
});
