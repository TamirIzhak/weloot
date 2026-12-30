import type { PlatformKey } from '@weloot/shared';

import type { ListingTileData } from './ListingTile';

/** Whether a copy plays on this console: made for it, or for the older one it takes. */
export const fitsConsole = (item: ListingTileData, console: PlatformKey) =>
  item.platform === console || (item.playsOn ?? []).includes(console);

/** The tile, saying which of the viewer's consoles an older console's copy works on. */
export function onConsoles<T extends ListingTileData>(
  item: T,
  consoles: readonly (PlatformKey | undefined)[],
): T {
  if (consoles.includes(item.platform)) return item;
  const worksOn = item.playsOn?.find((key) => consoles.includes(key));
  return worksOn ? { ...item, worksOn } : item;
}
