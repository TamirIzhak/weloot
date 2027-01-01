import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { KeyboardView } from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { OfferComposer } from '@/features/offers/OfferComposer';

/** Make an offer, or counter one (PRD W5, #24). */
export default function ComposeOffer() {
  const { t } = useTranslation();
  const auth = useAuth();
  const { listingId, conversationId, counter } = useLocalSearchParams<{
    listingId: string;
    conversationId?: string;
    counter?: string;
  }>();
  if (auth.status !== 'signedIn') return <Redirect href="/" />;
  return (
    <KeyboardView>
      <Stack.Screen
        options={{ title: t(counter ? 'offers.composer.counterTitle' : 'offers.composer.title') }}
      />
      <OfferComposer
        me={auth.user.uid}
        listingId={listingId}
        {...(conversationId ? { conversationId } : {})}
        {...(counter ? { counterOfferId: counter } : {})}
      />
    </KeyboardView>
  );
}
