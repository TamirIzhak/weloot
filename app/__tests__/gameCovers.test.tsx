import { fireEvent, render, screen } from '@testing-library/react-native';

import { GameCoverRow } from '@/features/catalog/GameCovers';

const mockAsked = jest.fn();
jest.mock('@/features/wantlist/useCovers', () => ({
  useCovers: (ids: number[]) => {
    if (ids.length > 0) mockAsked(...ids);
    return {};
  },
}));

const games = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    key: `g${i}`,
    igdbGameId: i + 1,
    gameTitle: `Game ${i}`,
    platform: 'ps5' as const,
  }));

describe('a row of games to choose from', () => {
  it('draws and looks up only the first of 1,000', async () => {
    await render(<GameCoverRow games={games(1000)} onToggle={jest.fn()} testID="row" />);
    expect(screen.getByTestId('row-g0')).toBeTruthy();
    expect(screen.queryByTestId('row-g40')).toBeNull();
    expect(new Set(mockAsked.mock.calls.flat()).size).toBeLessThan(40);
  });

  it('starts with what is chosen already, and says so', async () => {
    const onToggle = jest.fn();
    await render(
      <GameCoverRow
        games={games(1000)}
        selected={new Set(['g900'])}
        onToggle={onToggle}
        testID="row"
      />,
    );
    const chosen = screen.getByTestId('row-g900');
    expect(chosen.props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(screen.getByTestId('row-g1'));
    expect(onToggle).toHaveBeenCalledWith('g1');
  });
});
