import { playsOn } from './consoles';
import type { PlatformKey } from './enums';
import { distanceKm } from './geo';

// Matching (PRD W3): who has what you want, and who also wants what you have. Pure, so the Cloud Functions that
// keep `matches/{userId}/items/{otherUserId}` up to date and their tests share one definition.

/** A want list item as matching sees it: a game on one console, or on any (`platform` unset). */
export type MatchWant = {
  igdbGameId: number;
  platform?: PlatformKey | undefined;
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
  /** What they have that I want: games open to trade first, then the console I asked for. None, when only they want. */
  theirListingIds: string[];
  /** What I have, open to trade, that they want. */
  myListingIds: string[];
  /** Both sides have something to trade that the other wants. */
  perfect: boolean;
  /** They want a game of mine that's open to trade: something of theirs may come back for it. */
  swap: boolean;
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
    (isExact(want, listing) || (want.platform !== undefined && playsOn(listing, want.platform)))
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

/** A big collection is usually in one or two places. */
const spots = (listings: readonly MatchListing[]) => [
  ...new Map(listings.map((l) => [`${l.lat},${l.lng}`, l])).values(),
];

function closest(a: readonly MatchListing[], b: readonly MatchListing[]): number | undefined {
  let best: number | undefined;
  for (const x of spots(a)) {
    for (const y of spots(b)) {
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
    (input.perfect ? 100 : 0) -
    // Nothing I asked for: after everything that is.
    (input.theirCount === 0 ? 200 : 0) +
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
  allTheirs: readonly MatchListing[],
): MatchResult | null {
  const theirSwaps = theirs.filter((l) => l.isForTrade);
  const mySwaps = mine.filter((l) => l.isForTrade);
  const swap = mySwaps.length > 0;
  if (theirs.length === 0 && !swap) return null;
  const perfect = theirSwaps.length > 0 && mySwaps.length > 0;
  const distance = perfect
    ? closest(theirSwaps, mySwaps)
    : theirs.length > 0
      ? closest(theirs, allMine)
      : closest(allTheirs, mySwaps);
  return {
    theirListingIds: [...ids(theirSwaps), ...ids(theirs.filter((l) => !l.isForTrade))],
    myListingIds: ids(mySwaps),
    perfect,
    swap,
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
    forA: sideOf(bHasForA, aHasForB, input.aListings, input.bListings),
    forB: sideOf(aHasForB, bHasForA, input.bListings, input.aListings),
  };
}
