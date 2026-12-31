import { Image } from 'expo-image';
import { View } from 'react-native';

import { Text } from '@/components';
import { coverUrl } from '@/features/catalog/igdbImages';

/** One game of a swap: whose it is, its cover and its name. */
export function SwapSide({
  title,
  game,
  coverImageId,
  detail,
}: {
  title: string;
  game: string;
  coverImageId: string | undefined;
  /** Its console and condition, where a swap is decided on. */
  detail?: string;
}) {
  return (
    <View className="flex-1 items-center gap-1.5">
      <Text variant="caption" tone="secondary" numberOfLines={1}>
        {title}
      </Text>
      <View className="aspect-[3/4] w-full overflow-hidden rounded-[12px] bg-surface-raised">
        {coverImageId ? (
          <Image
            source={coverUrl(coverImageId, 'cover_big')}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
          />
        ) : null}
      </View>
      <Text className="text-center font-medium" numberOfLines={2}>
        {game}
      </Text>
      {detail ? (
        <Text variant="caption" tone="secondary" className="text-center">
          {detail}
        </Text>
      ) : null}
    </View>
  );
}
