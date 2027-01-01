import { create } from 'zustand';

/** Offers just declined or withdrawn: shown as over at once, and sent in a moment, while it can be taken back. */
export const useClosingOffers = create<{
  closing: Readonly<Record<string, 'declined' | 'withdrawn'>>;
  close: (offerId: string, as: 'declined' | 'withdrawn' | null) => void;
}>()((set) => ({
  closing: {},
  close: (offerId, as) =>
    set(({ closing }) => {
      const { [offerId]: _, ...rest } = closing;
      return { closing: as ? { ...rest, [offerId]: as } : rest };
    }),
}));
