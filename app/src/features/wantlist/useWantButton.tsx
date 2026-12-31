import { useWantToggle, type Offer } from './useWantToggle';
import { WantButton } from './WantButton';

/** The Wanted sign for a listing: marks this offer and puts its game on the list, or takes it off. */
export function useWantButton() {
  const want = useWantToggle();
  const button = (offer: Offer) => (
    <WantButton
      wanted={want.isMarked(offer)}
      ask={want.isLastMark(offer)}
      title={offer.gameTitle}
      onPress={() => want.toggleOffer(offer)}
      testID={`want-${offer.id}`}
    />
  );
  return button;
}
