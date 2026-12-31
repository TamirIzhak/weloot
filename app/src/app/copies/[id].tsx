import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { PLATFORMS, type PlatformKey } from '@weloot/shared';

import { CopiesScreen } from '@/features/home/FeedScreen';

/** From Home (#204) and from Wanted: every copy of a game, to choose from. `older`: also those that play on it. `id` is the catalog's. */
export default function Copies() {
  const params = useLocalSearchParams<{
    id: string;
    platform?: string;
    older?: string;
    title?: string;
  }>();
  const igdbGameId = Number(params.id);
  if (
    !Number.isInteger(igdbGameId) ||
    (params.platform !== undefined && !(params.platform in PLATFORMS))
  )
    return <Redirect href="/" />;
  return (
    <View className="flex-1 bg-bg">
      <Stack.Screen options={{ title: params.title ?? '' }} />
      <CopiesScreen
        igdbGameId={igdbGameId}
        platform={params.platform as PlatformKey | undefined}
        withOlder={params.older === '1'}
      />
    </View>
  );
}
