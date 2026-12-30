import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AddDone from '@/app/add/done';
import { useAddDraft } from '@/features/listings/addDraft';

const mockRegisterForPush = jest.fn();
const mockReplace = jest.fn();
jest.mock('@/features/notifications/push', () => ({
  registerForPush: (ask: boolean) => mockRegisterForPush(ask),
}));
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ listingId: 'l1' }),
  useRouter: () => ({ replace: mockReplace }),
}));

it('asks for notifications once a game is listed, so its offers arrive, and starts the next one afresh', async () => {
  useAddDraft.setState({ game: { igdbGameId: 1, title: 'Zelda', platforms: ['switch'] } });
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
  expect(useAddDraft.getState().game).toBeNull();
  await fireEvent.press(screen.getByTestId('add-photos'));
  expect(mockReplace).toHaveBeenCalledWith({
    pathname: '/listings/[id]/photos',
    params: { id: 'l1', fresh: '1' },
  });
  await fireEvent.press(screen.getByTestId('done-finish'));
  expect(mockReplace).toHaveBeenLastCalledWith({
    pathname: '/listings/[id]',
    params: { id: 'l1' },
  });
});
