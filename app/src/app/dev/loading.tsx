import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import {
  LoadingCard,
  LoadingChat,
  LoadingForm,
  LoadingGame,
  LoadingPerson,
  LoadingRows,
  LoadingSwap,
} from '@/components';
import { LoadingGrid } from '@/features/listings/grid/LoadingGrid';

/** Every placeholder, one under the other, to look at (development builds only). */
export default function LoadingPage() {
  const { t } = useTranslation();
  return (
    <ScrollView className="flex-1 bg-bg" contentContainerClassName="gap-8 py-6">
      <Stack.Screen options={{ title: t('common.loading'), headerShown: true }} />
      <LoadingGrid />
      <View className="gap-8 px-4">
        <LoadingRows rows={3} />
        <LoadingRows rows={3} picture="person" />
      </View>
      <LoadingGame />
      <LoadingSwap />
      <LoadingCard />
      <LoadingChat />
      <LoadingForm />
      <LoadingPerson />
    </ScrollView>
  );
}
