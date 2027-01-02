import { act, render, screen } from '@testing-library/react-native';
import { BackHandler } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '@/components';
import { LEAVE_MS, LeaveGuard } from '@/navigation/LeaveGuard';

const mockReplace = jest.fn();
let mockCanGoBack = false;
let mockPath = '/';
jest.mock('expo-router', () => {
  const router = {
    canGoBack: () => mockCanGoBack,
    replace: (...args: unknown[]) => mockReplace(...args),
  };
  return { useRouter: () => router, usePathname: () => mockPath };
});

let press: () => unknown;
/** What Back does: `true` stays in the app, `false` is left to navigation or to Android. */
async function back() {
  let stays: unknown;
  await act(async () => {
    stays = press();
  });
  return stays;
}

beforeEach(async () => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockCanGoBack = false;
  mockPath = '/';
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    press = () => handler({} as never);
    return { remove: () => undefined };
  });
});
afterEach(() => jest.useRealTimers());

const show = () =>
  render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <ToastProvider>
        <LeaveGuard />
      </ToastProvider>
    </SafeAreaProvider>,
  );

describe('Back, before it leaves the app', () => {
  it('says so first on Home, and leaves the second time', async () => {
    await show();
    expect(await back()).toBe(true);
    expect(screen.getByText('Go back again to leave')).toBeTruthy();
    expect(await back()).toBe(false);
  });

  it('says so again once the message is gone', async () => {
    await show();
    await back();
    await act(async () => {
      jest.advanceTimersByTime(LEAVE_MS + 1);
    });
    expect(screen.queryByText('Go back again to leave')).toBeNull();
    expect(await back()).toBe(true);
  });

  it('goes Home from a page that was opened from outside', async () => {
    mockPath = '/listings/l1';
    await show();
    expect(await back()).toBe(true);
    expect(mockReplace).toHaveBeenCalledWith('/');
  });

  it('leaves the rest to navigation', async () => {
    mockCanGoBack = true;
    await show();
    expect(await back()).toBe(false);
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
