import { wantsListing } from '@weloot/shared';

import type { Listing } from '@/features/listings/useListing';

/** The first of my games that a listing asks for in a swap (#173), or null. */
export function askedFor(listing: Listing, mine: readonly Listing[] | null): Listing | null {
  return (
    mine?.find(
      (game) =>
        game.isForTrade &&
        listing.swapFor.some((wish) =>
          wantsListing(wish, { ...game, lat: game.location.lat, lng: game.location.lng }),
        ),
    ) ?? null
  );
}
