import type { PlatformKey } from '@weloot/shared';

import type { ListingTileData } from './ListingTile';

/** Whether a copy plays on this console: made for it, or for the older one it takes. */
export const fitsConsole = (item: ListingTileData, console: PlatformKey) =>
  item.platform === console || (item.playsOn ?? []).includes(console);
