// Initialize i18n (English, since I18nManager.isRTL is false in Jest) so components render real text.
import '@/i18n';

// Icon fonts can't load in Jest; render the icon name instead so tests can still find icons.
jest.mock('@expo/vector-icons/Ionicons', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createElement } = require('react') as typeof import('react');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text } = require('react-native') as typeof import('react-native');
  return {
    __esModule: true,
    default: ({ name }: { name: string }) => createElement(Text, { testID: `icon-${name}` }, name),
  };
});

// AsyncStorage has no native module in Jest; the package ships an in-memory mock.
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Crash reporting talks to native Crashlytics (crash.test.ts unmocks it).
jest.mock('@/features/monitoring/crash', () => ({
  initMonitoring: jest.fn(),
  setMonitoringUser: jest.fn(),
  reportError: jest.fn(),
  trackAlertOpened: jest.fn(),
}));

// Push notifications talk to the native messaging module; tests of other features don't care (push.test.ts
// unmocks it).
jest.mock('@/features/notifications/push', () => ({
  registerForPush: jest.fn(async () => false),
  unregisterPush: jest.fn(async () => undefined),
  watchTokenRefresh: jest.fn(() => () => undefined),
  watchPushes: jest.fn(() => () => undefined),
  targetOf: jest.fn(() => null),
}));

// Sharing opens the native share sheet and logs analytics; feature tests check the buttons through these mocks
// (share.test.ts unmocks it).
jest.mock('@/features/share/share', () => ({
  shareDomain: () => 'weloot.test',
  listingLink: (id: string) => `https://weloot.test/l/${id}`,
  shareListing: jest.fn(async () => undefined),
  shareWantlist: jest.fn(async () => undefined),
}));

// Cards ask Storage for the owner's photo; without one they show the cover (photos.test.tsx has its own mock).
jest.mock('@react-native-firebase/storage', () => ({
  getStorage: () => ({}),
  ref: (_storage: unknown, path: string) => path,
  getDownloadURL: jest.fn(async (path: string) => `https://photos.test/${path}`),
}));
jest.mock('@react-native-firebase/analytics', () => ({
  getAnalytics: () => ({}),
  logEvent: jest.fn(),
}));

// The results map shows only in builds with a key.
process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY = 'test-key';

// Touches: gestures do nothing in tests, and show what they wrap.
jest.mock('react-native-gesture-handler', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const chain: object = new Proxy({}, { get: () => () => chain });
  return {
    GestureDetector: ({ children }: { children: unknown }) => children,
    GestureHandlerRootView: View,
    Gesture: new Proxy({}, { get: () => () => chain }),
  };
});

// Vibrations go to the phone; feel.test.ts and others check what was asked for.
jest.mock('expo-haptics', () => ({
  // Its lists of names, with the calls replaced.
  ...jest.requireActual<object>('expo-haptics'),
  performAndroidHapticsAsync: jest.fn(async () => undefined),
  selectionAsync: jest.fn(async () => undefined),
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
}));
