import type { ListingTileData } from '@/features/listings/grid/ListingTile';

import { useWantToggle } from './useWantToggle';
import { WantChest } from './WantChest';

/** The stash chest for a listing's card: puts its game in the stash, or takes it out. */
export function useChest() {
  const want = useWantToggle();
  const chest = (item: ListingTileData) => (
    <WantChest
      wanted={want.isWanted(item.igdbGameId, item.platform)}
      title={item.gameTitle}
      coverImageId={item.coverImageId}
      onPress={() =>
        want.toggle({
          igdbGameId: item.igdbGameId,
          platform: item.platform,
          gameTitle: item.gameTitle,
        })
      }
      testID={`want-${item.id}`}
    />
  );
  return chest;
}
