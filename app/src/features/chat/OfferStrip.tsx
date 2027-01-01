import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';

import { cn, Text } from '@/components';
import { MY_TURN, type Open, type Stage } from '@/features/offers/stage';
import { colors } from '@/theme/tokens';

import { SwapPair } from './SwapPair';

/** An offer's colour by who it waits for: gold for me, green for a deal, plain for the other side. */
export const FRAME: Record<Stage, string> = {
  answer: 'border-primary',
  confirm: 'border-primary',
  rate: 'border-primary',
  waiting: 'border-success',
  deal: 'border-success',
  sent: 'border-border',
};
export const STAGE_TONE = (stage: Stage) =>
  MY_TURN.has(stage) ? 'accent' : stage === 'sent' ? 'secondary' : 'success';

/** Every open offer with this person, above the chat (#326), and a new one. A press goes to its card. */
export function OfferStrip({
  offers,
  me,
  onOpen,
  onNew,
}: {
  offers: readonly Open[];
  me: string;
  onOpen: (offerId: string) => void;
  /** Left out when no offer can be made. */
  onNew: (() => void) | undefined;
}) {
  const { t } = useTranslation();
  if (offers.length === 0 && !onNew) return null;
  return (
    <View className="flex-row border-b-[3px] border-border bg-surface">
      <ScrollView
        horizontal
        className="flex-1"
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-2.5 px-3 py-2.5"
        testID="offer-strip"
      >
        {offers.map((offer) => (
          <Pressable
            key={offer.id}
            accessibilityRole="button"
            onPress={() => onOpen(offer.id)}
            className={cn(
              'min-w-[102px] items-center gap-1 rounded-card border-[3px] bg-bg px-2 pb-1 pt-2 active:opacity-80',
              FRAME[offer.stage],
            )}
            testID={`strip-${offer.id}`}
          >
            <SwapPair offer={offer} me={me} />
            <Text className="font-display text-[17px]" tone={STAGE_TONE(offer.stage)}>
              {t(`chat.stage.${offer.stage}`)}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      {onNew ? (
        <Pressable
          accessibilityRole="button"
          onPress={onNew}
          className="m-2.5 min-h-12 items-center justify-center rounded-card border-[3px] border-dashed border-border px-2 active:opacity-80"
          testID="chat-offer"
        >
          <Ionicons name="add" size={24} color={colors.accent} />
          <Text className="text-center font-display text-[17px]" tone="accent">
            {t('chat.newOffer')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
