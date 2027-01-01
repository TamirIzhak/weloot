import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { PLATFORMS, type PlatformKey } from '@weloot/shared';

import { FEED_KINDS, FEED_TITLE_KEYS, type FeedKind } from '@/features/home/feeds';
import { FeedScreen } from '@/features/home/FeedScreen';

/** Home → See all (#22). */
export default function Feed() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ kind: string; platform?: string }>();
  const platform =
    params.platform && params.platform in PLATFORMS ? (params.platform as PlatformKey) : undefined;
  const kind: FeedKind = FEED_KINDS.includes(params.kind as FeedKind)
    ? (params.kind as FeedKind)
    : 'near';
  return (
    <View className="flex-1 bg-bg">
      <Stack.Screen options={{ title: t(FEED_TITLE_KEYS[kind]) }} />
      <FeedScreen kind={kind} {...(platform ? { platform } : {})} />
    </View>
  );
}
