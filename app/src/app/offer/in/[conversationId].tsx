import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { KeyboardView } from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { OfferComposer } from '@/features/offers/OfferComposer';

/** Another offer in a chat, or a counter-offer to one of theirs (#326). */
export default function OfferInChat() {
  const { t } = useTranslation();
  const auth = useAuth();
  const { conversationId, counter } = useLocalSearchParams<{
    conversationId: string;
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
        conversationId={conversationId}
        {...(counter ? { counterOfferId: counter } : {})}
      />
    </KeyboardView>
  );
}
