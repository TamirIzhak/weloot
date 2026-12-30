import { genreKeys } from './genres';

describe('genreKeys', () => {
  it('groups IGDB genres, once each, in display order', () => {
    expect(genreKeys(['Tactical', 'Role-playing (RPG)', 'Strategy', 'Pinball'])).toEqual([
      'rpg',
      'strategy',
    ]);
    expect(genreKeys([])).toEqual([]);
  });
});
