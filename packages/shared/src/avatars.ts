/** The ready-made characters for a profile (#232), in the order they're offered. Drawn by scripts/draw-avatars.js. */
export const AVATARS = [
  'dragon',
  'fox',
  'gamer',
  'ghost',
  'redhead',
  'knight',
  'octopus',
  'pirate',
  'owl',
  'elf',
  'mimic',
  'panda',
  'ninja',
  'unicorn',
  'robot',
  'cat',
  'wizard',
  'slime',
  'astronaut',
  'axolotl',
  'viking',
  'frog',
  'skeleton',
  'ghoul',
] as const;
export type AvatarKey = (typeof AVATARS)[number];

/** Everyone has a character from the start: always the same one for the same person, until they choose. */
export function avatarFor(uid: string): AvatarKey {
  let sum = 0;
  for (const char of uid) sum = (sum * 31 + char.charCodeAt(0)) % 1_000_003;
  return AVATARS[sum % AVATARS.length] ?? AVATARS[0];
}

/** Someone's own photo: two places in turn, so a new one never shows as the old one and nothing piles up. */
export const profilePhotoPath = (uid: string, slot: 0 | 1) => `avatars/${uid}/${slot}.jpg`;
/** The place the next photo goes. */
export const nextPhotoSlot = (current: string | undefined): 0 | 1 =>
  current?.endsWith('/0.jpg') ? 1 : 0;
