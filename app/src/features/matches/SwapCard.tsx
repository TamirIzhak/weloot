import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { PLATFORMS } from '@weloot/shared';

import { Button, GameIcon, Text } from '@/components';
import { useListingLabels } from '@/features/listings/grid/listingLabels';
import { usePublicProfile } from '@/features/profile/usePublicProfile';
import { isolate } from '@/i18n';

import type { Swap } from './openSwaps';
import { SwapSide } from './SwapSide';

/** One swap both sides want: what I give, what I get, in what condition and how far. */
export function SwapCard({
  swap,
  onSkip,
  onOffer,
}: {
  swap: Swap;
  onSkip: () => void;
  onOffer: () => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const { distance } = useListingLabels(swap);
  const owner = usePublicProfile(swap.ownerId);
  const name = owner.status === 'ready' ? owner.profile.username : t('chat.someone');
  const detail = ({ platform, condition }: Pick<Swap, 'platform' | 'condition'>) =>
    [isolate(PLATFORMS[platform].label), t(`listings.condition.${condition}`)].join(' · ');
  return (
    <View className="gap-4 rounded-card bg-header p-4" testID={`swap-${swap.id}`}>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push({ pathname: '/listings/[id]', params: { id: swap.id } })}
        className="flex-row items-start gap-2 active:opacity-80"
        testID="swap-open"
      >
        <SwapSide
          title={t('home.swap.yours')}
          game={swap.mine.gameTitle}
          coverImageId={swap.mine.coverImageId}
          detail={detail(swap.mine)}
        />
        <View className="self-center">
          <GameIcon name="trade" size={38} />
        </View>
        <SwapSide
          title={t('home.swap.theirs', { name: isolate(name) })}
          game={swap.gameTitle}
          coverImageId={swap.coverImageId}
          detail={detail(swap)}
        />
      </Pressable>
      <Text className="text-center">
        {[swap.areaName && isolate(swap.areaName), distance].filter(Boolean).join(' · ')}
      </Text>
      <View className="flex-row gap-2.5">
        <Button
          variant="secondary"
          size="lg"
          label={t('matches.skip')}
          onPress={onSkip}
          testID="swap-skip"
        />
        <Button
          size="lg"
          className="flex-1"
          label={t('matches.offer')}
          onPress={onOffer}
          testID="swap-offer"
        />
      </View>
    </View>
  );
}
