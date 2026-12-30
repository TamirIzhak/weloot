import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import Home from '@/app/(tabs)/index';
import { TabBarVisibilityProvider } from '@/navigation/TabBarVisibility';

const mockGetDoc = jest.fn();
const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: () => undefined,
}));
let mockWants: unknown[] = [];
jest.mock('@/features/wantlist/wantlistApi', () => ({
  useWantlist: () => ({ status: 'ready', items: mockWants }),
}));

jest.mock('@react-native-firebase/firestore', () => ({
  getFirestore: jest.fn(() => ({})),
  doc: jest.fn((_db: unknown, path: string) => ({ path })),
  getDoc: (...args: unknown[]) => mockGetDoc(...args),
}));

let mockUid: string | undefined;
jest.mock('@/features/search/useViewer', () => ({ useViewer: () => ({ uid: mockUid }) }));
jest.mock('@/lib/firebase', () => ({ initFirebase: jest.fn(() => '192.168.1.10') }));
// The feed itself is tested in homeFeed.test.tsx.
jest.mock('@/features/home/HomeScreen', () => ({
  HomeScreen: () => {
    const { Text } = jest.requireActual('react-native') as typeof import('react-native');
    return <Text testID="home-feed">feed</Text>;
  },
}));

const SAFE_AREA = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const wrap = (ui: ReactElement) => (
  <SafeAreaProvider initialMetrics={SAFE_AREA}>
    <TabBarVisibilityProvider>{ui}</TabBarVisibilityProvider>
  </SafeAreaProvider>
);
const renderHome = (ui: ReactElement = <Home />) => render(wrap(ui));

describe('Home tab', () => {
  beforeEach(() => {
    mockGetDoc.mockReset();
    mockGetDoc.mockResolvedValue({ exists: () => false });
  });

  it('shows the wordmark, the location chip and the feed', async () => {
    await renderHome();
    expect(screen.getByText('WeLoot')).toBeTruthy();
    expect(screen.getByTestId('location-chip')).toBeTruthy();
    expect(screen.getByTestId('home-feed')).toBeTruthy();
  });

  it('opens the stash from the chest, for signed-in users only', async () => {
    mockUid = undefined;
    const guest = await renderHome();
    expect(screen.queryByTestId('home-wantlist')).toBeNull();
    await guest.unmount();
    mockUid = 'me';
    await renderHome();
    await fireEvent.press(screen.getByTestId('home-wantlist'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/me/[section]',
      params: { section: 'wantlist' },
    });
    mockUid = undefined;
  });

  it('shows how many games are in the stash, and nothing for an empty one', async () => {
    mockUid = 'me';
    mockWants = [];
    const page = await renderHome();
    expect(screen.queryByTestId('stash-count')).toBeNull();
    mockWants = [{}, {}, {}];
    await act(async () => page.rerender(wrap(<Home />)));
    expect(screen.getByTestId('stash-count')).toHaveTextContent('3');
    mockUid = undefined;
  });

  it('opens Search ready to type from the search box', async () => {
    await renderHome();
    await fireEvent.press(screen.getByTestId('home-search'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/search',
      params: { type: expect.any(String) },
    });
  });

  it('shows a successful Firestore read in development', async () => {
    await renderHome();
    expect(await screen.findByText('Firestore: OK (emulator @ 192.168.1.10)')).toBeTruthy();
    expect(mockGetDoc).toHaveBeenCalledWith({ path: 'config/app' });
  });

  it('shows the error when the Firestore read fails', async () => {
    mockGetDoc.mockRejectedValue(new Error('[firestore/permission-denied] denied'));
    await renderHome();
    expect(await screen.findByText('Firestore: [firestore/permission-denied] denied')).toBeTruthy();
  });

  it('links to the component kitchen sink in development', async () => {
    await renderHome();
    await fireEvent.press(screen.getByRole('button', { name: 'Component kitchen sink' }));
    expect(mockPush).toHaveBeenCalledWith('/dev/kitchen-sink');
  });

  it('labels the dev sample feed as not real listings', async () => {
    await renderHome();
    expect(screen.getByText('Dev sample feed · not real listings')).toBeTruthy();
  });
});
