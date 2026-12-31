import { create } from 'zustand';

/**
 * Listings that are half of a perfect match: their owner wants a game of mine too. Kept by `useMatches`, which Home
 * always listens to, so cards anywhere can show it without asking the server again.
 */
export const usePerfect = create<{ ids: ReadonlySet<string> }>()(() => ({ ids: new Set() }));

export const setPerfect = (ids: readonly string[]) => usePerfect.setState({ ids: new Set(ids) });
