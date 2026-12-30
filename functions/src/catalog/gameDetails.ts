import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { HttpsError } from 'firebase-functions/v2/https';
import { z } from 'zod';

import {
  ESRB_AGES,
  GAME_DETAILS_MAX_AGE_MS,
  gameDetailsInputSchema,
  gameDetailsSchema,
  PEGI_AGES,
  type AgeRating,
  type EsrbRating,
  type GameDetailsResult,
} from '@weloot/shared';

import type { IgdbClient } from './igdbClient';

// About a game (#128): age rating and description, from IGDB on the first view, then from `gameDetails/{igdbId}`. Per
// game rather than in the nightly sync: adding fields to all ~33,000 games would cost a write each.

const MAX_SUMMARY = 1500;

const ratedSchema = z.object({
  organization: z.object({ name: z.string() }),
  rating_category: z.object({ rating: z.string() }),
});
const detailsRowSchema = z.object({
  summary: z.string().optional(),
  age_ratings: z.array(z.unknown()).default([]),
});

export const detailsQuery = (igdbGameId: number) =>
  `fields summary,age_ratings.organization.name,age_ratings.rating_category.rating; where id = ${igdbGameId}; limit 1;`;

const NUMBER_WORDS: Record<string, number> = {
  three: 3,
  seven: 7,
  twelve: 12,
  sixteen: 16,
  eighteen: 18,
};

/** PEGI when the game has it (what's printed on boxes sold in Israel), otherwise ESRB. */
export function toAgeRating(rows: readonly unknown[]): AgeRating | undefined {
  const rated = rows.flatMap((row) => {
    const parsed = ratedSchema.safeParse(row);
    if (!parsed.success) return [];
    const { organization, rating_category: category } = parsed.data;
    return [{ system: organization.name.toUpperCase(), rating: category.rating.trim() }];
  });
  for (const { system, rating } of rated) {
    if (system !== 'PEGI') continue;
    const age = NUMBER_WORDS[rating.toLowerCase()] ?? Number.parseInt(rating, 10);
    if (PEGI_AGES.some((known) => known === age))
      return { system: 'PEGI', label: String(age), minAge: age };
  }
  for (const { system, rating } of rated) {
    if (system !== 'ESRB') continue;
    const label = (rating.toUpperCase() === 'E10' ? 'E10+' : rating.toUpperCase()) as EsrbRating;
    const minAge = ESRB_AGES[label];
    if (minAge !== undefined) return { system: 'ESRB', label, minAge };
  }
  if (rated.length > 0) logger.info('gameDetails: no PEGI or ESRB rating understood', { rated });
  return undefined;
}

export type GameDetailsDeps = {
  db: Firestore;
  /** Null when the Twitch keys aren't set. */
  igdb: IgdbClient | null;
  now?: () => number;
};

/**
 * Open to guests, like the game page. Only games in the catalog are looked up, each once in half a year, so calls
 * can't run up IGDB requests or writes.
 */
export async function handleGameDetails(
  data: unknown,
  { db, igdb, now = Date.now }: GameDetailsDeps,
): Promise<GameDetailsResult> {
  const input = gameDetailsInputSchema.safeParse(data);
  if (!input.success) throw new HttpsError('invalid-argument', 'Expected { igdbGameId }');
  const id = String(input.data.igdbGameId);
  const ref = db.collection('gameDetails').doc(id);
  const saved = gameDetailsSchema.safeParse((await ref.get()).data());
  if (saved.success && now() - saved.data.loadedAt.toMillis() < GAME_DETAILS_MAX_AGE_MS) {
    return resultOf(saved.data);
  }
  if (!(await db.collection('games').doc(id).get()).exists) {
    throw new HttpsError('not-found', 'Unknown game');
  }
  if (!igdb) throw new HttpsError('unavailable', 'IGDB is not configured');

  let row: unknown;
  try {
    [row] = await igdb.query('games', detailsQuery(input.data.igdbGameId));
  } catch (error) {
    logger.warn('gameDetails: IGDB failed', { id, error: String(error) });
    if (saved.success) return resultOf(saved.data); // Old, but true enough.
    throw new HttpsError('unavailable', 'IGDB failed');
  }
  // A game IGDB no longer has is saved too, empty: asking again wouldn't help.
  const details = detailsRowSchema.parse(row ?? {});
  const ageRating = toAgeRating(details.age_ratings);
  const summary = details.summary?.trim().slice(0, MAX_SUMMARY);
  const result: GameDetailsResult = {
    ...(ageRating ? { ageRating } : {}),
    ...(summary ? { summary } : {}),
  };
  await ref.set({ ...result, loadedAt: Timestamp.fromMillis(now()) });
  return result;
}

const resultOf = ({ ageRating, summary }: GameDetailsResult): GameDetailsResult => ({
  ...(ageRating ? { ageRating } : {}),
  ...(summary ? { summary } : {}),
});
