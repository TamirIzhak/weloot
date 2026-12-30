import { z } from 'zod';

import { timestampSchema } from './schemas';

// About a game (#128): the age rating and a short description, loaded from IGDB the first time someone opens the
// game and kept in `gameDetails/{igdbId}` (public to read, written by functions only).

/** PEGI's ages, and ESRB's ratings with the age each stands for. `RP` (rating pending) says nothing, so it's left out. */
export const PEGI_AGES = [3, 7, 12, 16, 18] as const;
export const ESRB_AGES = { EC: 3, E: 6, 'E10+': 10, T: 13, M: 17, AO: 18 } as const;
export type EsrbRating = keyof typeof ESRB_AGES;

export const ageRatingSchema = z.object({
  system: z.enum(['PEGI', 'ESRB']),
  /** As printed on the box: "18", "M". */
  label: z.string().min(1),
  minAge: z.number().int().min(0).max(18),
});
export type AgeRating = z.infer<typeof ageRatingSchema>;

export const gameDetailsSchema = z.object({
  ageRating: ageRatingSchema.optional(),
  /** IGDB's summary, in English. */
  summary: z.string().min(1).optional(),
  loadedAt: timestampSchema,
});
export type GameDetails = z.infer<typeof gameDetailsSchema>;

/** What the `gameDetails` function returns. */
export const gameDetailsResultSchema = gameDetailsSchema.omit({ loadedAt: true });
export type GameDetailsResult = z.infer<typeof gameDetailsResultSchema>;

export const gameDetailsInputSchema = z.object({ igdbGameId: z.number().int().positive() });
export type GameDetailsInput = z.infer<typeof gameDetailsInputSchema>;

/** Loaded again after this long: descriptions and ratings hardly change. */
export const GAME_DETAILS_MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;
