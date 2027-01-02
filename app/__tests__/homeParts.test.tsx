import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { keys, pop } from '@/features/home/stage/keys';
import { NEAR_MAX, NEAR_MIN, ROOM, SPOTS } from '@/features/home/stage/near';
import { CHEST_OPENING_MS, lidOpen } from '@/features/wantlist/chestMotion';
import { lidFromFront } from '@/features/wantlist/lid';
import { StashDrop } from '@/features/wantlist/StashDrop';
import { WantButton } from '@/features/wantlist/WantButton';

const mockFeel = jest.fn();
jest.mock('@/features/feel/feel', () => ({ feel: (feeling: string) => mockFeel(feeling) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('keys', () => {
  it('stays before the first and after the last, and meets each in between', () => {
    const at = (t: number) => keys(t, [1, 2, 4], [0, 10, -10]);
    expect([0, 1, 2, 4, 9].map(at)).toEqual([0, 0, 10, -10, -10]);
    expect(at(1.5)).toBeCloseTo(5);
    expect(at(3)).toBeCloseTo(0);
  });

  it('goes past the end and back with pop', () => {
    expect(keys(0.7, [0, 1], [0, 1], pop)).toBeGreaterThan(1);
    expect(keys(1, [0, 1], [0, 1], pop)).toBe(1);
  });
});

describe('lidOpen', () => {
  it('opens wide, slams shut and stays shut', () => {
    expect(lidOpen(0.4)).toBe(1);
    expect([0, 0.6, 0.72, 1].map(lidOpen)).toEqual([0, 0, 0, 0]);
  });
});

describe('lidFromFront', () => {
  it('is shut flat on the box, and stands behind it when open', () => {
    expect(lidFromFront(0)).toEqual({ inside: 0, front: 1 });
    const open = lidFromFront(1);
    expect(open.inside).toBeGreaterThan(1);
    expect(open.front).toBeLessThan(0.4);
  });
});

describe('WantButton', () => {
  function Sign({ initially }: { initially: boolean }) {
    const [wanted, setWanted] = useState(initially);
    return <WantButton wanted={wanted} title="Zelda" onPress={() => setWanted(!wanted)} />;
  }

  it('fills when a game goes in, stays a poster, and comes off with a tap', async () => {
    await render(<Sign initially={false} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Add Zelda to your wanted games' }));
    expect(screen.getByTestId('want-stamp')).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.queryByTestId('want-stamp')).toBeNull();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Remove Zelda from your wanted games' }),
    );
    expect(screen.getByRole('button', { name: 'Add Zelda to your wanted games' })).toBeTruthy();
  });
});

describe('StashDrop', () => {
  it('is felt once, as the lid shuts on the game', async () => {
    await render(<StashDrop coverImageId="co1" />);
    await act(async () => {
      jest.advanceTimersByTime(CHEST_OPENING_MS / 2);
    });
    expect(mockFeel).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(CHEST_OPENING_MS);
    });
    expect(mockFeel.mock.calls).toEqual([['thud']]);
  });
});

describe("the stage's map", () => {
  it('has room for every cover once the map is all the way in, the closest game from the start', () => {
    expect(ROOM[0]).toBe(0);
    expect(Math.max(...ROOM)).toBeLessThan(2.9);
    expect(NEAR_MAX).toBeGreaterThanOrEqual(NEAR_MIN);
  });

  it('puts nearer games nearer the middle', () => {
    const away = SPOTS.map(({ x, y }) => Math.hypot(x, y));
    expect(away).toEqual([...away].sort((a, b) => a - b));
  });
});
