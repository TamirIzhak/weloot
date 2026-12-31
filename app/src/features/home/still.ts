import { useState } from 'react';
import { create } from 'zustand';

type StillStore = {
  /** Home is the open tab, also under a page opened from it. */
  atHome: boolean;
  still: boolean;
  /** The user changed what they want: what Home shows stays where it is while they're there. */
  hold: () => void;
  release: () => void;
  openTab: (name: string | undefined) => void;
};

/**
 * Keeps Home from moving under the user's finger (#253): a game added to Wanted changes the matches, and with them the best
 * swap and "For you". They change on the next pull or the next time Home is opened from another tab.
 */
export const useStill = create<StillStore>()((set) => ({
  atHome: true,
  still: false,
  hold: () => void set(({ atHome }) => ({ still: atHome })),
  release: () => void set({ still: false }),
  openTab: (name) => void set({ atHome: name === 'index', still: false }),
}));

/**
 * `live`, or what it was when Home was told to hold still. Also while it loads again (`null`), so nothing is replaced by a
 * placeholder. `sign` tells one value from another; `owner` is whose it is.
 */
export function useHeld<T>(live: T | null, sign: string, owner: string | undefined): T | null {
  const still = useStill((s) => s.still);
  const [held, setHeld] = useState<{ sign: string; owner: string | undefined; value: T } | null>(
    null,
  );
  const mine = held?.owner === owner ? held : null;
  if (live !== null && (mine === null || (!still && mine.sign !== sign)))
    setHeld({ sign, owner, value: live });
  return mine && (still || live === null) ? mine.value : live;
}
