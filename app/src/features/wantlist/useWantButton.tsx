import type { ListingTileData } from '@/features/listings/grid/ListingTile';

import { useWantToggle } from './useWantToggle';
import { WantButton } from './WantButton';

/** The Wanted sign for a listing's card: puts its game on the list, or takes it off. */
export function useWantButton() {
  const want = useWantToggle();
  const button = (item: ListingTileData) => (
    <WantButton
      wanted={want.isWanted(item.igdbGameId, item.platform)}
      title={item.gameTitle}
      coverImageId={item.coverImageId}
      onPress={() =>
        want.toggle({
          igdbGameId: item.igdbGameId,
          platform: item.platform,
          gameTitle: item.gameTitle,
          coverImageId: item.coverImageId,
        })
      }
      testID={`want-${item.id}`}
    />
  );
  return button;
}
