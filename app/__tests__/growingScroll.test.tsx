import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { GROWS_BY, GrowingScroll } from '@/features/stash/GrowingScroll';

const scrolled = (y: number, height: number) =>
  fireEvent.scroll(screen.getByTestId('page'), {
    nativeEvent: {
      contentOffset: { x: 0, y },
      contentSize: { width: 400, height },
      layoutMeasurement: { width: 400, height: 800 },
    },
  });

it('draws more once the end is near, and again only after that was drawn', async () => {
  await render(
    <GrowingScroll testID="page">{(limit) => <Text testID="limit">{limit}</Text>}</GrowingScroll>,
  );
  const limit = () => screen.getByTestId('limit').props.children as number;
  await scrolled(100, 4000);
  expect(limit()).toBe(GROWS_BY);
  await scrolled(2500, 4000);
  await scrolled(2600, 4000);
  expect(limit()).toBe(GROWS_BY * 2);
  await scrolled(6500, 8000);
  expect(limit()).toBe(GROWS_BY * 3);
});
