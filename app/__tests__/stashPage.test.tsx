import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import MySection from '@/app/me/[section]';

const mockSetParams = jest.fn();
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
  useRouter: () => ({ setParams: mockSetParams }),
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

describe('the stash', () => {
  it('has both lists as tabs, under the chest', async () => {
    mockParams = { section: 'wantlist' };
    await render(<MySection />);
    expect(screen.getByText('wanted list')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('games-tab-library'));
    expect(mockSetParams).toHaveBeenCalledWith({ section: 'library' });
    // The navigator calls this on its own, outside the page: a component with hooks there crashed.
    const title = mockOptions.headerTitle?.();
    await render(<>{title}</>);
    expect(screen.getByText('The stash')).toBeTruthy();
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
