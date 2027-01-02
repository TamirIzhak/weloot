import { OfferError } from './offersApi';

const ERROR_KEY: Partial<Record<OfferError['reason'], string>> = {
  listingUnavailable: 'offers.errors.listingUnavailable',
  notForSale: 'offers.errors.notForSale',
  tooManyOffers: 'offers.errors.tooManyOffers',
  blocked: 'offers.errors.blocked',
  ownListing: 'offers.errors.ownListing',
  rateLimited: 'offers.errors.rateLimited',
};

/** What to say when an offer wasn't sent. Opening a chat has a daily limit; offers inside one are only slowed down. */
export function offerErrorKey(error: unknown, newChat: boolean): string {
  const reason = error instanceof OfferError ? error.reason : 'unknown';
  return (
    (reason === 'rateLimited' && newChat ? 'offers.errors.newChatsLimit' : ERROR_KEY[reason]) ??
    FAILED
  );
}

const FAILED = 'offers.errors.failed';
/** Whether sending the same again can help. */
export const canRetryOffer = (key: string) => key === FAILED;
