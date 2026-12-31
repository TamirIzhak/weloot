import { gameKey, seriesKey, shuffled } from './titles';

describe('gameKey', () => {
  it.each([
    ['The Elder Scrolls V: Skyrim', 'The Elder Scrolls V: Skyrim - Special Edition'],
    ['The Elder Scrolls V: Skyrim', 'The Elder Scrolls V: Skyrim Anniversary Edition'],
    ['The Witcher 3: Wild Hunt', 'The Witcher 3: Wild Hunt – Game of the Year Edition'],
    ['Resident Evil 4', 'Resident Evil 4: Gold Edition'],
    ['Ghost of Tsushima', "Ghost of Tsushima: Director's Cut"],
    ['Ghost of Tsushima', 'Ghost of Tsushima Director’s Cut'],
    ['Horizon Zero Dawn', 'Horizon Zero Dawn: Complete Edition'],
    ['Horizon Zero Dawn', 'Horizon Zero Dawn Remastered'],
    ['Super Mario Party Jamboree', 'Super Mario Party Jamboree: Nintendo Switch 2 Edition'],
    ['Pokémon Violet', 'Pokemon Violet™'],
  ])('%s = %s', (a, b) => {
    expect(gameKey(b)).toBe(gameKey(a));
  });

  it.each([
    ['God of War', 'God of War Ragnarök'],
    ['FIFA 22', 'FIFA 23'],
    ['Final Fantasy VII Remake', 'Final Fantasy VII Rebirth'],
    ['Resident Evil 2', 'Resident Evil 3'],
  ])('%s is not %s', (a, b) => {
    expect(gameKey(b)).not.toBe(gameKey(a));
  });

  it('never ends up empty', () => {
    expect(gameKey('Remastered')).toBe('remastered');
    expect(seriesKey('1942')).toBe('1942');
  });
});

describe('seriesKey', () => {
  it.each([
    ['FIFA 22', 'FIFA 23'],
    ['NBA 2K23', 'NBA 2K24'],
    ["Marvel's Spider-Man", "Marvel's Spider-Man 2"],
    ['The Last of Us Part I', 'The Last of Us Part II Remastered'],
    ["Assassin's Creed: Mirage", "Assassin's Creed: Shadows"],
  ])('%s goes with %s', (a, b) => {
    expect(seriesKey(b)).toBe(seriesKey(a));
  });
});

it('shuffles without losing or repeating anything', () => {
  const items = [1, 2, 3, 4, 5];
  expect(shuffled(items).sort()).toEqual(items);
  expect(shuffled(items, () => 0)).not.toEqual(items);
});
