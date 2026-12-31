import { swipedTo } from '@/components/SwipeBetween';

describe('a swipe between pages', () => {
  it('goes to the page on the side it comes from', () => {
    expect(swipedTo(-120, 0, 0, 2, false)).toBe(1);
    expect(swipedTo(120, 0, 1, 2, false)).toBe(0);
    // In Hebrew the next one is on the left.
    expect(swipedTo(120, 0, 0, 2, true)).toBe(1);
    expect(swipedTo(-120, 0, 1, 2, true)).toBe(0);
  });

  it('stays at the ends, and after a small or a taken back swipe', () => {
    expect(swipedTo(120, 0, 0, 2, false)).toBe(-1);
    expect(swipedTo(-120, 0, 1, 2, false)).toBe(-1);
    expect(swipedTo(-40, -100, 0, 2, false)).toBe(-1);
    expect(swipedTo(-40, 900, 0, 2, false)).toBe(-1);
    expect(swipedTo(-40, -900, 0, 2, false)).toBe(1);
  });
});
