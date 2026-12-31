import { create } from 'zustand';

type Point = { x: number; y: number };

/** A game on its way into the tab bar's chest. `from` is where it was tapped. */
export type Drop = { id: number; coverImageId: string | undefined; from: Point | null };

export const useChestDrop = create<{
  /** The bar with the chest is on screen: not under another page. */
  ready: boolean;
  tapped: Point | null;
  drop: Drop | null;
}>()(() => ({ ready: false, tapped: null, drop: null }));

/** Where a game's poster was tapped: its cover sets off from there. */
export const tappedAt = (at: Point | null) => useChestDrop.setState({ tapped: at });

/** Drops a game into the bar's chest; false when there's no chest on screen to drop it into. */
export function dropInChest(coverImageId: string | undefined): boolean {
  const { ready, tapped, drop } = useChestDrop.getState();
  if (!ready) return false;
  useChestDrop.setState({
    tapped: null,
    drop: { id: (drop?.id ?? 0) + 1, coverImageId, from: tapped },
  });
  return true;
}
