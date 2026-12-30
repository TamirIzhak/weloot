// Genres people can explore by (Search filters, Home rows, game pages). IGDB's finer genres are grouped into what
// players look for; its remaining ones (e.g. Pinball) stay in the catalog only.

/** Our genres, most looked for first, with the IGDB genre names each covers. */
export const GENRES = {
  adventure: ['Adventure'],
  rpg: ['Role-playing (RPG)'],
  shooter: ['Shooter'],
  sport: ['Sport'],
  racing: ['Racing'],
  platformer: ['Platform'],
  fighting: ['Fighting', "Hack and slash/Beat 'em up"],
  strategy: [
    'Strategy',
    'Real Time Strategy (RTS)',
    'Turn-based strategy (TBS)',
    'Tactical',
    'MOBA',
  ],
  simulator: ['Simulator'],
  puzzle: ['Puzzle', 'Point-and-click'],
  party: ['Music', 'Quiz/Trivia', 'Card & Board Game', 'Arcade'],
  indie: ['Indie', 'Visual Novel'],
} as const satisfies Record<string, readonly string[]>;
export type GenreKey = keyof typeof GENRES;
export const GENRE_KEYS = Object.keys(GENRES) as GenreKey[];

/** Our genres for a catalog game's IGDB genre names. */
export function genreKeys(igdbNames: readonly string[]): GenreKey[] {
  return GENRE_KEYS.filter((key) =>
    (GENRES[key] as readonly string[]).some((name) => igdbNames.includes(name)),
  );
}
