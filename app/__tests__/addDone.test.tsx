import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AddDone from '@/app/add/done';

const mockRegisterForPush = jest.fn();
jest.mock('@/features/notifications/push', () => ({
  registerForPush: (ask: boolean) => mockRegisterForPush(ask),
}));
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ listingId: 'l1' }),
  useRouter: () => ({ replace: jest.fn() }),
}));

it('asks for notifications once a game is listed, so its offers arrive', async () => {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <AddDone />
    </SafeAreaProvider>,
  );
  expect(screen.getByTestId('add-done')).toBeTruthy();
  expect(mockRegisterForPush).toHaveBeenCalledTimes(1);
  expect(mockRegisterForPush).toHaveBeenCalledWith(true);
});
