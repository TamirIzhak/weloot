import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { NameStage, type LongName } from '@/features/home/nameStage';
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

describe('NameStage', () => {
  const name = (left: number, top: number) => {
    const stop = jest.fn();
    const play = jest.fn(() => 1000);
    const long: LongName = { where: (found) => found(left, top, 100), play, stop };
    return { long, play, stop };
  };
  const newStage = () => new NameStage(() => ({ width: 400, top: 100, bottom: 700 }));

  it('scrolls one name at a time, nearest the middle first, each once', () => {
    const stage = newStage();
    const far = name(0, 600);
    const middle = name(0, 390);
    // Cut by the screen's edge, and above the visible part.
    const cut = name(350, 400);
    const above = name(0, 50);
    [far, middle, cut, above].forEach((n) => stage.add(n.long));
    stage.settled();
    jest.advanceTimersByTime(900);
    expect(middle.play).toHaveBeenCalledTimes(1);
    expect(far.play).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1700);
    expect(middle.stop).toHaveBeenCalled();
    expect(far.play).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(20_000);
    expect(middle.play).toHaveBeenCalledTimes(1);
    expect(cut.play).not.toHaveBeenCalled();
    expect(above.play).not.toHaveBeenCalled();
  });

  it('stops while the screen moves and starts over when it is still', () => {
    const stage = newStage();
    const one = name(0, 400);
    stage.add(one.long);
    stage.settled();
    jest.advanceTimersByTime(900);
    stage.hush();
    expect(one.stop).toHaveBeenCalled();
    jest.advanceTimersByTime(10_000);
    expect(one.play).toHaveBeenCalledTimes(1);
    stage.settled();
    jest.advanceTimersByTime(900);
    expect(one.play).toHaveBeenCalledTimes(2);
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

  it('fills when a game goes in, stays a poster, and asks before it removes', async () => {
    await render(<Sign initially={false} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Add Zelda to Wanted' }));
    expect(screen.getByTestId('want-stamp')).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.queryByTestId('want-stamp')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Remove Zelda from Wanted' }));
    expect(screen.getByRole('button', { name: 'Remove Zelda from Wanted' })).toBeTruthy();
    await fireEvent.press(screen.getByTestId('want-remove-confirm'));
    expect(screen.getByRole('button', { name: 'Add Zelda to Wanted' })).toBeTruthy();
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
