import type { MatchDoc } from '@weloot/shared';

import type { ListingTileData } from '@/features/listings/grid/ListingTile';
import type { Listing } from '@/features/listings/useListing';

/** Something to get: whose it is, and whether it's on my want list. */
export type Get = ListingTileData & { ownerId: string; perfect: boolean };
/** A game of mine that someone wants, and what they have for it, best first. */
export type Trade = { mine: Listing; gets: Get[] };

/** The same few people shouldn't fill a game's row with everything they own. */
const PER_PERSON = 3;
const PER_GAME = 20;

type SwapMatch = Pick<MatchDoc, 'theirListingIds' | 'myListingIds' | 'perfect'> & {
  otherUserId: string;
};

const byTitle = (a: Trade, b: Trade) => a.mine.gameTitle.localeCompare(b.mine.gameTitle);
const hasPerfect = ({ gets }: Trade) => (gets.some((get) => get.perfect) ? 1 : 0);

/**
 * What each of my games can get. First what I want, then what else those people list: for the same console first, then
 * the nearest. My games in the order of what they get: a perfect match, then the most to choose from.
 */
export function arrangeTrades({
  matches,
  mine,
  theirs,
  radiusKm,
  isOpen,
}: {
  matches: readonly SwapMatch[];
  mine: readonly Listing[];
  /** Everything those people list that's known, whoever lists it. */
  theirs: readonly Omit<Get, 'perfect'>[];
  radiusKm: number;
  isOpen: (theirs: { id: string; ownerId: string }, mineId: string) => boolean;
}): Trade[] {
  const byOwner = new Map<string, Omit<Get, 'perfect'>[]>();
  for (const tile of new Map(theirs.map((t) => [t.id, t])).values()) {
    if (!tile.isForTrade || (tile.distanceKm ?? 0) > radiusKm) continue;
    byOwner.set(tile.ownerId, [...(byOwner.get(tile.ownerId) ?? []), tile]);
  }
  const wantMine = new Map<string, SwapMatch[]>();
  for (const match of matches)
    for (const id of match.myListingIds) wantMine.set(id, [...(wantMine.get(id) ?? []), match]);

  return mine
    .map((game): Trade => {
      const others = (console: string) => (console === game.platform ? 0 : 1);
      const near = (a: Omit<Get, 'perfect'>, b: Omit<Get, 'perfect'>) =>
        others(a.platform) - others(b.platform) || (a.distanceKm ?? 0) - (b.distanceKm ?? 0);
      const gets = (wantMine.get(game.id) ?? []).flatMap((match) => {
        const wanted = new Set(match.perfect ? match.theirListingIds : []);
        const open = (byOwner.get(match.otherUserId) ?? []).filter(
          (tile) => tile.igdbGameId !== game.igdbGameId && isOpen(tile, game.id),
        );
        return [
          ...open.filter((tile) => wanted.has(tile.id)).map((tile) => ({ ...tile, perfect: true })),
          ...open
            .filter((tile) => !wanted.has(tile.id))
            .sort(near)
            .slice(0, PER_PERSON)
            .map((tile) => ({ ...tile, perfect: false })),
        ];
      });
      gets.sort((a, b) => Number(b.perfect) - Number(a.perfect) || near(a, b));
      return { mine: game, gets: gets.slice(0, PER_GAME) };
    })
    .filter(({ gets }) => gets.length > 0)
    .sort(
      (a, b) => hasPerfect(b) - hasPerfect(a) || b.gets.length - a.gets.length || byTitle(a, b),
    );
}
