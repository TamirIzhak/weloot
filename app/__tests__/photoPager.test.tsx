import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { pageAfter, PhotoPager } from '@/features/listings/PhotoPager';
import { panLimit } from '@/features/listings/PhotoViewer';

const pager = (count: number) => (
  <PhotoPager
    large
    count={count}
    width={300}
    renderPicture={(i) => <Text>{`picture ${i}`}</Text>}
    testID="pager"
  />
);

describe('PhotoPager', () => {
  it('turns the page after a long swipe or a quick one, and never past the ends', () => {
    expect(pageAfter(0, 3, 40, 0, 300)).toBe(0);
    expect(pageAfter(0, 3, 120, 0, 300)).toBe(1);
    expect(pageAfter(1, 3, -20, -800, 300)).toBe(0);
    expect(pageAfter(2, 3, 200, 900, 300)).toBe(2);
    expect(pageAfter(0, 3, -200, -900, 300)).toBe(0);
  });

  it('shows one picture alone without circles', async () => {
    await render(pager(1));
    expect(screen.getByText('picture 0')).toBeTruthy();
    expect(screen.queryByTestId('photo-dots')).toBeNull();
  });

  it('loads only the first picture until it is turned, also by a screen reader', async () => {
    await render(pager(4));
    expect(screen.getByTestId('photo-dots').children).toHaveLength(4);
    expect(screen.queryByText('picture 1')).toBeNull();
    await fireEvent(screen.getByTestId('pager'), 'accessibilityAction', {
      nativeEvent: { actionName: 'increment' },
    });
    expect(screen.getByText('picture 1')).toBeTruthy();
    expect(screen.queryByText('picture 3')).toBeNull();
    expect(screen.getByTestId('pager').props.accessibilityValue).toEqual({ text: 'Photo 2 of 4' });
  });
});

describe('panLimit', () => {
  it('keeps a zoomed picture over the screen', () => {
    expect(panLimit(500, 300, 2)).toBe(150);
    expect(panLimit(-20, 300, 2)).toBe(-20);
    expect(Math.abs(panLimit(80, 300, 1))).toBe(0);
  });
});
