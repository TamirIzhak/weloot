import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { CoverMarker } from '@/features/search/CoverMarker';

jest.mock('react-native-maps', () => ({
  Marker: (jest.requireActual('react-native') as typeof import('react-native')).View,
}));

const pass = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });
const followed = () => screen.getByTestId('marker').props.tracksViewChanges as boolean;

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('is drawn again when its cover arrives, however late, and rests before and after', async () => {
  await render(
    <CoverMarker
      lat={32}
      lng={34}
      cover="a"
      dot={false}
      selected={false}
      label="Elden Ring"
      onPress={jest.fn()}
      testID="marker"
    />,
  );
  expect(followed()).toBe(true);
  await pass(400);
  expect(followed()).toBe(false);
  await pass(20_000);
  await fireEvent(screen.getByTestId('cover-a'), 'load');
  expect(followed()).toBe(true);
  await pass(400);
  expect(followed()).toBe(false);
});
