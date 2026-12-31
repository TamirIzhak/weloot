import { useState } from 'react';

import type { Deal } from '@weloot/shared';

/**
 * The order of a list, new each time the user pulls it down. `next` gets the IDs on screen and all that were loaded
 * before asking again. `null` until the first pull: the list's own order.
 */
export function useDeal() {
  const [deal, setDeal] = useState<Deal | null>(null);
  const next = (seen: Iterable<string>, known: Iterable<string>) =>
    setDeal((last) => ({
      seed: (last?.seed ?? 0) + 1,
      seen: new Set(seen),
      known: new Set(known),
    }));
  return { deal, next };
}
