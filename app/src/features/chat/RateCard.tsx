import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Button, Input, Text, useToast } from '@/components';
import { OfferError, rateUser } from '@/features/offers/offersApi';
import { colors } from '@/theme/tokens';

const STARS = [1, 2, 3, 4, 5] as const;

/** After a completed swap (PRD W9, #36): rate the other trader once, 1–5 stars and an optional comment. */
export function RateCard({
  conversationId,
  offerId,
  name,
}: {
  conversationId: string;
  offerId: string;
  name: string;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);
  // At once: the deal says so a moment later, and then this card goes.
  const [sent, setSent] = useState(false);

  if (sent) {
    return (
      <Text variant="caption" tone="muted" testID="rate-done">
        {t('chat.rate.thanks')}
      </Text>
    );
  }

  const send = async () => {
    setSending(true);
    try {
      await rateUser({
        conversationId,
        offerId,
        stars,
        ...(comment.trim() ? { comment: comment.trim() } : {}),
      });
      setSent(true);
      toast.show(t('chat.rate.thanks'), 'success');
    } catch (error) {
      const already = error instanceof OfferError && error.reason === 'alreadyRated';
      if (already) setSent(true);
      toast.show(
        t(already ? 'chat.rate.thanks' : 'offers.errors.failed'),
        already ? 'success' : 'error',
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <View className="gap-2" testID="rate-card">
      <Text className="font-medium">{t('chat.rate.title', { name })}</Text>
      <View className="flex-row gap-1" accessibilityRole="radiogroup">
        {STARS.map((n) => (
          <Pressable
            key={n}
            accessibilityRole="radio"
            accessibilityState={{ checked: stars === n }}
            accessibilityLabel={t('chat.rate.stars', { count: n })}
            onPress={() => setStars(n)}
            hitSlop={4}
            testID={`rate-star-${n}`}
          >
            <Ionicons
              name={n <= stars ? 'star' : 'star-outline'}
              size={28}
              color={colors.warning}
            />
          </Pressable>
        ))}
      </View>
      <Input
        label={t('chat.rate.comment')}
        value={comment}
        onChangeText={setComment}
        maxLength={500}
        testID="rate-comment"
      />
      <Button
        label={t('chat.rate.send')}
        disabled={stars === 0 || sending}
        loading={sending}
        onPress={() => void send()}
        testID="rate-send"
      />
    </View>
  );
}
