import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useToast } from '@/components';
import { registerForPush } from '@/features/notifications/push';
import { canRetryOffer, offerErrorKey } from '@/features/offers/offerErrors';
import { startConversation } from '@/features/offers/offersApi';

import { sendLater } from './laterOffer';
import { swapKey, useSwapChoices } from './openSwaps';

type Sent = { id: string; gameTitle: string; mine: { id: string } };

/** Offers a swap in a moment, so it can still be taken back (`onUndo`), and says how it went. */
export function useSendSwap(): (swap: Sent, onUndo: () => void) => void {
  const { t } = useTranslation();
  const toast = useToast();
  const router = useRouter();
  const offer = useSwapChoices((s) => s.offer);

  const send = ({ id, gameTitle, mine }: Sent) => {
    const key = swapKey({ id, mine });
    offer(key, true);
    startConversation({
      listingId: id,
      opener: 'offer',
      offer: { itemsFrom: [mine.id], itemsTo: [id], cashAgorot: 0 },
    }).then(
      ({ conversationId }) => {
        toast.show(t('matches.sent'), 'success', {
          title: gameTitle,
          go: {
            label: t('offers.openChat'),
            onPress: () =>
              router.push({ pathname: '/conversations/[id]', params: { id: conversationId } }),
          },
        });
        // A push when they answer is the point of sending an offer: ask now, if not asked yet.
        void registerForPush(true);
      },
      (error: unknown) => {
        offer(key, false);
        const reason = offerErrorKey(error, true);
        toast.show(
          t(reason),
          'error',
          canRetryOffer(reason) ? { retry: () => send({ id, gameTitle, mine }) } : undefined,
        );
      },
    );
  };

  return (swap, onUndo) => {
    const key = swapKey(swap);
    offer(key, true);
    const cancel = sendLater(() => send(swap));
    toast.show(t('matches.sending'), 'success', {
      title: swap.gameTitle,
      undo: () => {
        cancel();
        offer(key, false);
        onUndo();
      },
    });
  };
}
