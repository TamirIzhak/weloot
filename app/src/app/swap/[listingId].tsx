import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useAuth } from '@/features/auth/AuthProvider';
import { ReadySwap } from '@/features/matches/ReadySwap';

/** A perfect match, from a push or the inbox: the offer is ready and waits for a yes. */
export default function SwapPage() {
  const { t } = useTranslation();
  const auth = useAuth();
  const { listingId, mine } = useLocalSearchParams<{ listingId: string; mine?: string }>();
  if (auth.status === 'loading') return <View className="flex-1 bg-bg" />;
  if (auth.status !== 'signedIn')
    return <Redirect href={{ pathname: '/listings/[id]', params: { id: listingId } }} />;
  return (
    <View className="flex-1 bg-bg">
      <Stack.Screen options={{ title: t('matches.perfect') }} />
      <ReadySwap me={auth.user.uid} listingId={listingId} mineId={mine} />
    </View>
  );
}
