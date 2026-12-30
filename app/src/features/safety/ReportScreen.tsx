import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { PLATFORMS, type ReportReason, type ReportTarget } from '@weloot/shared';

import { Button, Card, cn, ConsoleName, Input, Text, useToast } from '@/components';
import { coverUrl } from '@/features/catalog/igdbImages';
import { useListing } from '@/features/listings/useListing';
import { usePublicProfile } from '@/features/profile/usePublicProfile';
import { isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

import { ReportError, submitReport } from './reportApi';

/** Reasons that fit each kind of target (the rest, like "the swap didn't happen", belong to deals). */
const REASONS: Record<ReportTarget, readonly ReportReason[]> = {
  listing: ['scam', 'fake_or_damaged', 'offensive', 'spam', 'other'],
  user: ['scam', 'offensive', 'spam', 'no_show', 'other'],
  message: ['offensive', 'scam', 'spam', 'other'],
  deal: ['swap_didnt_happen', 'fake_or_damaged', 'no_show', 'scam', 'other'],
};

const ERROR_KEY: Record<string, string> = {
  rateLimited: 'safety.report.errors.rateLimited',
  notFound: 'safety.report.errors.notFound',
  ownTarget: 'safety.report.errors.ownTarget',
};

/** Who or what the report is about, so it's clear before sending. */
function About({
  targetType,
  targetId,
  name,
  quote,
}: {
  targetType: ReportTarget;
  targetId: string;
  name: string | undefined;
  quote: string | undefined;
}) {
  const { t } = useTranslation();
  const listing = useListing(targetType === 'listing' ? targetId : undefined);
  const profile = usePublicProfile(targetType === 'user' && !name ? targetId : undefined);
  const who = name ?? (profile.status === 'ready' ? profile.profile.username : t('chat.someone'));

  if (targetType === 'listing') {
    if (listing.status !== 'ready') return null;
    const { gameTitle, coverImageId, platform } = listing.listing;
    return (
      <Card className="flex-row items-center gap-3 p-3" testID="report-about">
        <View className="h-16 w-12 overflow-hidden rounded-button bg-surface-raised">
          {coverImageId ? (
            <Image
              source={coverUrl(coverImageId, 'cover_small')}
              style={{ width: '100%', height: '100%' }}
              contentFit="cover"
            />
          ) : null}
        </View>
        <View className="flex-1">
          <Text variant="caption" tone="secondary">
            {t('safety.report.aboutListing')}
          </Text>
          <Text className="font-medium" numberOfLines={2}>
            {gameTitle}
          </Text>
          <ConsoleName label={PLATFORMS[platform].label} />
        </View>
      </Card>
    );
  }
  const title =
    targetType === 'user'
      ? t('safety.report.aboutUser')
      : targetType === 'message'
        ? t('safety.report.aboutMessage', { name: isolate(who) })
        : t('safety.report.aboutDeal');
  const detail = targetType === 'user' ? who : quote;
  return (
    <Card className="flex-row items-center gap-3 p-3" testID="report-about">
      <Ionicons
        name={targetType === 'message' ? 'chatbubble-outline' : 'person-outline'}
        size={24}
        color={colors.primary}
      />
      <View className="flex-1">
        <Text variant="caption" tone="secondary">
          {title}
        </Text>
        {detail ? (
          <Text className="font-medium" numberOfLines={3}>
            {detail}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

/** Report something for review by support (PRD W9): a reason and optional details. */
export function ReportScreen({
  targetType,
  targetId,
  name,
  quote,
  onDone,
}: {
  targetType: ReportTarget;
  targetId: string;
  /** The other person's name, when the screen before knows it. */
  name?: string;
  /** The reported message. */
  quote?: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);
  const reasons = REASONS[targetType];

  const send = async () => {
    if (!reason) return;
    setSending(true);
    try {
      await submitReport({
        targetType,
        targetId,
        reason,
        ...(details.trim() ? { details: details.trim() } : {}),
      });
      toast.show(t('safety.report.sent'), 'success');
      onDone();
    } catch (error) {
      const key = error instanceof ReportError ? ERROR_KEY[error.reason] : undefined;
      toast.show(t(key ?? 'safety.report.errors.failed'), 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <View className="gap-5" testID="report-screen">
      <About targetType={targetType} targetId={targetId} name={name} quote={quote} />
      <View className="gap-2">
        <Text variant="heading">{t('safety.report.reason')}</Text>
        {reasons.map((r) => (
          <Pressable
            key={r}
            accessibilityRole="radio"
            accessibilityState={{ checked: reason === r }}
            onPress={() => setReason(r)}
            className={cn(
              'min-h-12 flex-row items-center gap-3 rounded-button border-[3px] bg-surface px-3 active:bg-surface-raised',
              reason === r ? 'border-primary' : 'border-border',
            )}
            testID={`report-reason-${r}`}
          >
            <Ionicons
              name={reason === r ? 'radio-button-on' : 'radio-button-off'}
              size={22}
              color={reason === r ? colors.primary : colors['text-secondary']}
            />
            <Text className="flex-1">{t(`safety.report.reasons.${r}`)}</Text>
          </Pressable>
        ))}
      </View>
      <Input
        label={t('safety.report.details')}
        placeholder={t('safety.report.detailsPlaceholder')}
        value={details}
        onChangeText={setDetails}
        multiline
        maxLength={1000}
        testID="report-details"
      />
      <Text variant="caption" tone="secondary">
        {t('safety.report.intro')}
      </Text>
      <Button
        size="lg"
        label={t('safety.report.send')}
        disabled={!reason}
        loading={sending}
        onPress={() => void send()}
        testID="report-send"
      />
    </View>
  );
}
