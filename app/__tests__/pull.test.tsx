import { act, render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import { View } from 'react-native';

import { PullArea } from '@/features/refresh/PullArea';
import { SETTLE_MS, LID_SHUT_MS, PULL_REST, usePull } from '@/features/refresh/usePull';

const mockFeel = jest.fn();
jest.mock('@/features/feel/feel', () => ({ feel: (feeling: string) => mockFeel(feeling) }));
const mockHandlers: Record<string, (event: { absoluteY: number }) => void> = {};
jest.mock('react-native-gesture-handler', () => {
  const chain: object = new Proxy(
    {},
    {
      get: (_, name: string) => (value: unknown) => {
        if (typeof value === 'function') mockHandlers[name] = value as never;
        return chain;
      },
    },
  );
  return { Gesture: new Proxy({}, { get: () => () => chain }) };
});

const load = jest.fn();
const deal = jest.fn();
function List({ at = 0 }: { at?: number }) {
  const { list: _, ...pull } = usePull({ load, deal });
  const { scrollY } = pull;
  useEffect(() => scrollY.set(at), [scrollY, at]);
  return (
    <PullArea pull={pull}>
      <View />
    </PullArea>
  );
}
const drag = (by: number) =>
  act(async () => {
    mockHandlers.onUpdate?.({ absoluteY: 100 });
    mockHandlers.onUpdate?.({ absoluteY: 100 + by });
    mockHandlers.onFinalize?.({ absoluteY: 100 + by });
    await jest.advanceTimersByTimeAsync(1);
  });
const pass = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  load.mockResolvedValue(undefined);
});
afterEach(() => jest.useRealTimers());

describe('pulling a list down', () => {
  it('asks for more, and deals as soon as they are here', async () => {
    await render(<List />);
    await drag(PULL_REST * 2);
    expect(load).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('refreshing')).toBeTruthy();
    expect(deal).not.toHaveBeenCalled();
    await pass(SETTLE_MS);
    expect(deal).toHaveBeenCalledTimes(1);
    await pass(LID_SHUT_MS);
    expect(screen.queryByTestId('refreshing')).toBeNull();
  });

  it('does nothing for a short pull, or further down the list', async () => {
    const view = await render(<List />);
    await drag(40);
    await view.rerender(<List at={300} />);
    await drag(PULL_REST * 3);
    expect(load).not.toHaveBeenCalled();
  });

  it('is felt once when it is far enough, and again only after going well back', async () => {
    await render(<List />);
    const pull = (...stops: number[]) =>
      act(async () => {
        for (const by of stops) mockHandlers.onUpdate?.({ absoluteY: 100 + by });
        await jest.advanceTimersByTimeAsync(1);
      });
    await pull(0, PULL_REST);
    expect(mockFeel).not.toHaveBeenCalled();
    // The list follows at about half speed, and the finger trembles around the edge.
    await pull(170, 165, 170, 200);
    expect(mockFeel.mock.calls).toEqual([['tick']]);
    await pull(60, 200);
    expect(mockFeel).toHaveBeenCalledTimes(2);
  });

  it('can be taken back before letting go', async () => {
    await render(<List />);
    await act(async () => {
      for (const absoluteY of [100, 400, 90, 80]) mockHandlers.onUpdate?.({ absoluteY });
      mockHandlers.onFinalize?.({ absoluteY: 80 });
    });
    expect(load).not.toHaveBeenCalled();
  });

  it('pulls once at a time, and still deals when loading fails', async () => {
    load.mockRejectedValue(new Error('offline'));
    await render(<List />);
    await drag(PULL_REST * 2);
    await drag(PULL_REST * 2);
    expect(load).toHaveBeenCalledTimes(1);
    await pass(SETTLE_MS + LID_SHUT_MS);
    expect(deal).toHaveBeenCalledTimes(1);
    await drag(PULL_REST * 2);
    expect(load).toHaveBeenCalledTimes(2);
  });
});
