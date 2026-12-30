import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ListingMapScreen } from '@/features/listings/ListingMapScreen';

/** Where a game is, on a map (#184); open to guests, like the game page. */
export default function ListingMapPage() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <View className="flex-1 bg-bg">
      <Stack.Screen options={{ title: t('listings.map.title') }} />
      <ListingMapScreen listingId={id} />
    </View>
  );
}
