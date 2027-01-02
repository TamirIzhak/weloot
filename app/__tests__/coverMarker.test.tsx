import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { CoverMarker } from '@/features/search/CoverMarker';

const mockRedraw = jest.fn();
jest.mock('react-native-maps', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  function Marker({ ref, ...props }: { ref?: React.Ref<{ redraw: () => void }> }) {
    React.useImperativeHandle(ref, () => ({ redraw: mockRedraw }));
    return <View {...props} />;
  }
  return { Marker };
});

const pass = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });
const followed = () => screen.getByTestId('marker').props.tracksViewChanges as boolean;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => jest.useRealTimers());

const show = () =>
  render(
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

it('is drawn again when its cover arrives, however late, and rests before and after', async () => {
  await show();
  expect(followed()).toBe(true);
  await pass(400);
  expect(followed()).toBe(false);
  await pass(20_000);
  await fireEvent(screen.getByTestId('cover-a'), 'load');
  expect(followed()).toBe(true);
  await pass(400);
  expect(followed()).toBe(false);
  // Android no longer follows it by then: it's asked to draw it.
  expect(mockRedraw).toHaveBeenCalledTimes(2);
});

it('tries a cover that failed to download again, and gives up in the end', async () => {
  await show();
  for (const wait of [2_000, 6_000, 20_000]) {
    const before = screen.getByTestId('cover-a');
    await fireEvent(before, 'error');
    await pass(wait - 1);
    expect(screen.getByTestId('cover-a')).toBe(before);
    await pass(1);
    expect(screen.getByTestId('cover-a')).not.toBe(before);
  }
  const last = screen.getByTestId('cover-a');
  await fireEvent(last, 'error');
  await pass(60_000);
  expect(screen.getByTestId('cover-a')).toBe(last);
  await fireEvent(last, 'load');
  await pass(400);
  expect(mockRedraw).toHaveBeenCalled();
});
