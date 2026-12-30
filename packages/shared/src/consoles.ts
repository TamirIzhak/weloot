import type { PlatformKey } from './enums';

// Which copies play on which console (owner decision, 2026-12-31): the newer console of a maker takes the older one's
// games, never the other way round. One rule for matching, alerts, search and the app.

/** The older console whose games a newer one plays. */
export const PLAYS_OLDER: Partial<Record<PlatformKey, PlatformKey>> = {
  ps5: 'ps4',
  switch2: 'switch',
  xbox_series: 'xbox_one',
};

/**
 * Games known not to run on the newer console, by catalog title. From the makers' own lists as of December 2026;
 * Nintendo fixes some with every update, so this one is worth another look now and then.
 */
const NOT_ON_NEWER: Partial<Record<PlatformKey, readonly string[]>> = {
  ps4: [
    'Afro Samurai 2: Revenge of Kuma Volume One',
    'Hitman Go: Definitive Edition',
    'Just Deal With It!',
    'Robinson: The Journey',
    'Shadwen',
    'We Sing',
  ],
  switch: [
    'Crypt Carnage',
    'Drakkar Crew',
    'Herdling',
    'ILA: A Frosty Glide',
    'Kiyo: Bunny Tyranny',
    'Lost Twins 2',
    'Megadimension Neptunia VII',
    'Operation: Tango',
    'Rain World',
    'Slay the Princess: The Pristine Cut',
    'Truck Simulator USA',
  ],
};
const bare = (title: string) => title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const EXCEPTIONS = new Set(
  Object.entries(NOT_ON_NEWER).flatMap(([platform, titles]) =>
    titles.map((title) => `${platform}_${bare(title)}`),
  ),
);

/** A copy as this rule sees it: the console on its box, and what else decides where it plays. */
export type GameCopy = {
  platform: PlatformKey;
  gameTitle?: string | undefined;
  /** An Xbox Series disc whose box also says Xbox One. */
  alsoXboxOne?: boolean | undefined;
};

/** The other consoles a copy plays on, besides the one on its box. */
export function alsoPlaysOn(copy: GameCopy): PlatformKey[] {
  if (copy.platform === 'xbox_series') return copy.alsoXboxOne ? ['xbox_one'] : [];
  if (copy.gameTitle && EXCEPTIONS.has(`${copy.platform}_${bare(copy.gameTitle)}`)) return [];
  return (Object.keys(PLAYS_OLDER) as PlatformKey[]).filter(
    (newer) => PLAYS_OLDER[newer] === copy.platform,
  );
}

/** Whether a copy plays on a console. */
export function playsOn(copy: GameCopy, platform: PlatformKey): boolean {
  return copy.platform === platform || alsoPlaysOn(copy).includes(platform);
}
