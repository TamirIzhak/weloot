import { isCalled } from '@/features/stash/StashSearch';

describe('searching a stash list', () => {
  it('finds a title by its words, without accents, capitals or punctuation', () => {
    expect(isCalled('God of War Ragnarök', 'ragnarok god')).toBe(true);
    expect(isCalled("Marvel's Spider-Man 2", 'spider man')).toBe(true);
    expect(isCalled('Elden Ring', 'zelda')).toBe(false);
    expect(isCalled('Elden Ring', '  ')).toBe(true);
  });
});
