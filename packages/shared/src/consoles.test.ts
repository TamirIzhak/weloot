import { alsoPlaysOn, playsOn } from './consoles';

describe('which console plays which copy', () => {
  it('lets a newer console take the older one’s games, never the other way round', () => {
    expect(playsOn({ platform: 'ps4' }, 'ps5')).toBe(true);
    expect(playsOn({ platform: 'ps5' }, 'ps4')).toBe(false);
    expect(playsOn({ platform: 'switch' }, 'switch2')).toBe(true);
    expect(playsOn({ platform: 'switch2' }, 'switch')).toBe(false);
    expect(playsOn({ platform: 'xbox_one' }, 'xbox_series')).toBe(true);
    expect(playsOn({ platform: 'xbox_series' }, 'xbox_one')).toBe(false);
  });

  it('never crosses makers', () => {
    expect(alsoPlaysOn({ platform: 'ps4' })).toEqual(['ps5']);
    expect(alsoPlaysOn({ platform: 'ps5' })).toEqual([]);
  });

  it('knows Xbox discs that say both consoles on the box', () => {
    expect(alsoPlaysOn({ platform: 'xbox_series', alsoXboxOne: true })).toEqual(['xbox_one']);
    // Means nothing on another console.
    expect(alsoPlaysOn({ platform: 'ps5', alsoXboxOne: true })).toEqual([]);
  });

  it('knows the games that don’t run on the newer console, however the title is punctuated', () => {
    expect(alsoPlaysOn({ platform: 'ps4', gameTitle: 'Robinson - The Journey' })).toEqual([]);
    expect(alsoPlaysOn({ platform: 'switch', gameTitle: 'Rain World' })).toEqual([]);
    // The same game on another maker's console is fine.
    expect(alsoPlaysOn({ platform: 'ps4', gameTitle: 'Rain World' })).toEqual(['ps5']);
  });
});
