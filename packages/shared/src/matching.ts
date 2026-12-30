import { playsOn } from './consoles';
import type { PlatformKey } from './enums';
import { distanceKm } from './geo';

// Matching (PRD W3): who has what you want, and who also wants what you have. Pure, so the Cloud Functions that
// keep `matches/{userId}/items/{otherUserId}` up to date and their tests share one definition.

/** A want list item as matching sees it: a game on one console, or on any (`platform` unset). */
export type MatchWant = {
  igdbGameId: number;
  platform?: PlatformKey | undefined;
  /** Not an older console's copy, even if it plays on this one. */
  exactConsole?: boolean | undefined;
};

/** An active listing as matching sees it. */
export type MatchListing = {
  id: string;
  igdbGameId: number;
  platform: PlatformKey;
  gameTitle?: string | undefined;
  alsoXboxOne?: boolean | undefined;
  hasPhotos: boolean;
  /** Only games open to trade make a swap (owner decision, 2026-12-30). */
  isForTrade: boolean;
  lat: number;
  lng: number;
};

/** One side's view of a match: what the other user has for me, what I have for them. */
export type MatchResult = {
  /** What they have that I want: games open to trade first, then the console I asked for. */
  theirListingIds: string[];
  /** What I have, open to trade, that they want. */
  myListingIds: string[];
  /** Both sides have something to trade that the other wants. */
  perfect: boolean;
  score: number;
  /** Closest pair of listings between the two users, when both have one involved. */
  distanceKm?: number;
};

/** The console asked for, or any. */
const isExact = (want: MatchWant, listing: Pick<MatchListing, 'platform'>) =>
  want.platform === undefined || want.platform === listing.platform;

/** Whether a listing is something a want list item asks for: the same game, in a copy that plays on that console. */
export function wantsListing(
  want: MatchWant,
  listing: Pick<MatchListing, 'igdbGameId' | 'platform' | 'gameTitle' | 'alsoXboxOne'>,
): boolean {
  return (
    want.igdbGameId === listing.igdbGameId &&
    (isExact(want, listing) ||
      (!want.exactConsole && want.platform !== undefined && playsOn(listing, want.platform)))
  );
}

function wanted(listings: readonly MatchListing[], wants: readonly MatchWant[]): MatchListing[] {
  const fits = (listing: MatchListing, exact: boolean) =>
    wants.some((want) => wantsListing(want, listing) && (!exact || isExact(want, listing)));
  const byId = [...listings].sort((a, b) => (a.id < b.id ? -1 : 1));
  // The console asked for first, then copies for an older one.
  const exact = byId.filter((listing) => fits(listing, true));
  return [...exact, ...byId.filter((l) => !exact.includes(l) && fits(l, false))];
}

function closest(a: readonly MatchListing[], b: readonly MatchListing[]): number | undefined {
  let best: number | undefined;
  for (const x of a) {
    for (const y of b) {
      const d = distanceKm(x, y);
      if (best === undefined || d < best) best = d;
    }
  }
  return best === undefined ? undefined : Math.round(best * 10) / 10;
}

/**
 * Ranking (PRD W3: more mutual games + shorter distance + photos = higher). A perfect match always outranks a
 * one-way one; counts are capped so one huge collection doesn't drown everything else. Distance weighs most after
 * that: a neighbor with one game comes before two games at the other end of the country.
 */
export function matchScore(input: {
  perfect: boolean;
  theirCount: number;
  myCount: number;
  theirPhotos: boolean;
  distanceKm?: number;
}): number {
  const distancePenalty = Math.min(input.distanceKm ?? 0, 100) / 2;
  return (
    (input.perfect ? 100 : 0) +
    10 * Math.min(input.theirCount, 5) +
    5 * Math.min(input.myCount, 5) +
    (input.theirPhotos ? 5 : 0) -
    distancePenalty
  );
}

const ids = (listings: readonly MatchListing[]) => listings.map((l) => l.id);

function sideOf(
  theirs: MatchListing[],
  mine: MatchListing[],
  allMine: readonly MatchListing[],
): MatchResult | null {
  // Only "they have something I want" makes a match for me (one-way); "I have something they want" alone is a
  // match for them.
  if (theirs.length === 0) return null;
  const theirSwaps = theirs.filter((l) => l.isForTrade);
  const mySwaps = mine.filter((l) => l.isForTrade);
  const perfect = theirSwaps.length > 0 && mySwaps.length > 0;
  const distance = perfect ? closest(theirSwaps, mySwaps) : closest(theirs, allMine);
  return {
    theirListingIds: [...ids(theirSwaps), ...ids(theirs.filter((l) => !l.isForTrade))],
    myListingIds: ids(mySwaps),
    perfect,
    score: matchScore({
      perfect,
      theirCount: theirs.length,
      myCount: perfect ? mySwaps.length : 0,
      theirPhotos: theirs.some((l) => l.hasPhotos),
      ...(distance !== undefined ? { distanceKm: distance } : {}),
    }),
    ...(distance !== undefined ? { distanceKm: distance } : {}),
  };
}

/**
 * The match between two users from both sides, from their want lists and **active** listings only (callers pass
 * nothing else). `forA` is what A sees about B (null = no match for A), `forB` the other way round.
 */
export function computeMatch(input: {
  aWants: readonly MatchWant[];
  bWants: readonly MatchWant[];
  aListings: readonly MatchListing[];
  bListings: readonly MatchListing[];
}): { forA: MatchResult | null; forB: MatchResult | null } {
  const bHasForA = wanted(input.bListings, input.aWants);
  const aHasForB = wanted(input.aListings, input.bWants);
  return {
    forA: sideOf(bHasForA, aHasForB, input.aListings),
    forB: sideOf(aHasForB, bHasForA, input.bListings),
  };
}
