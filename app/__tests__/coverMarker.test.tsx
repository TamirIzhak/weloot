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

it('is drawn again for each cover, also one that arrives late, and rests in between', async () => {
  await render(
    <CoverMarker
      lat={32}
      lng={34}
      covers={['a', 'b']}
      selected={false}
      label="2 games"
      onPress={jest.fn()}
      testID="marker"
    />,
  );
  expect(followed()).toBe(true);
  await pass(400);
  expect(followed()).toBe(false);
  await pass(20_000);
  for (const id of ['a', 'b']) {
    await fireEvent(screen.getByTestId(`cover-${id}`), 'load');
    expect(followed()).toBe(true);
    await pass(400);
    expect(followed()).toBe(false);
  }
});
