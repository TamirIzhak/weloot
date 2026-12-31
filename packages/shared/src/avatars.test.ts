import { AVATARS, avatarFor, nextPhotoSlot } from './avatars';
import { userProfileSchema } from './schemas';

describe('profile pictures (#232)', () => {
  it('gives everyone the same character every time, from all of them', () => {
    expect(avatarFor('u1')).toBe(avatarFor('u1'));
    const given = new Set(Array.from({ length: 2000 }, (_, i) => avatarFor(`user-${i}`)));
    expect(given.size).toBe(AVATARS.length);
  });

  it('puts a new photo in the other place', () => {
    expect(nextPhotoSlot(undefined)).toBe(0);
    expect(nextPhotoSlot('avatars/u1/0.jpg')).toBe(1);
    expect(nextPhotoSlot('avatars/u1/1.jpg')).toBe(0);
  });

  it('reads a profile with a character this version does not know', () => {
    const at = { toMillis: () => 0 };
    const profile = userProfileSchema.parse({
      username: 'Gamer_1',
      usernameLower: 'gamer_1',
      ratingAvg: 0,
      ratingCount: 0,
      completedTrades: 0,
      avatar: 'later',
      createdAt: at,
      updatedAt: at,
    });
    expect(profile.avatar).toBeUndefined();
  });
});
