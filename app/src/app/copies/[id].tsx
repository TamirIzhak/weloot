import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { PLATFORMS, type PlatformKey } from '@weloot/shared';

import { CopiesScreen } from '@/features/home/FeedScreen';

/** Home → a game with several copies (#204): all of them, to choose from. `id` is the catalog's. */
export default function Copies() {
  const params = useLocalSearchParams<{ id: string; platform: string; title?: string }>();
  const igdbGameId = Number(params.id);
  if (!Number.isInteger(igdbGameId) || !(params.platform in PLATFORMS))
    return <Redirect href="/" />;
  return (
    <View className="flex-1 bg-bg">
      <Stack.Screen options={{ title: params.title ?? '' }} />
      <CopiesScreen igdbGameId={igdbGameId} platform={params.platform as PlatformKey} />
    </View>
  );
}
