import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Button, FormScreen, LoadingSwap, Sign, Text, useToast } from '@/components';
import { GameCover } from '@/features/catalog/GameCovers';
import { useListingLabels } from '@/features/listings/grid/listingLabels';
import { listingToTile } from '@/features/listings/tileData';
import { useListing, type Listing } from '@/features/listings/useListing';
import { useBrowsingLocation } from '@/features/location/browsingLocation';
import { registerForPush } from '@/features/notifications/push';
import { canRetryOffer, offerErrorKey } from '@/features/offers/offerErrors';
import { startConversation, useChatAbout } from '@/features/offers/offersApi';
import { Avatar } from '@/features/profile/Avatar';
import { PersonLink } from '@/features/profile/PersonLink';
import { usePublicProfile } from '@/features/profile/usePublicProfile';
import { currentLanguage, isolate } from '@/i18n';

import { coverOf } from './TradeWindow';
import { useSwapMatchState } from './useSwapMatch';

const COVER = 132;

/**
 * The last step of a swap from Matches, Home or the inbox (owner, 2027-01-01): who it's with and both games, each a press away from its own
 * page. Nothing is sent until the button is pressed; then the chat opens.
 */
export function ReadySwap({
  me,
  listingId,
  mineId,
}: {
  me: string;
  listingId: string;
  /** From a push it isn't known: then it's the one the match is about. */
  mineId: string | undefined;
}) {
  const theirs = useListing(listingId);
  const owner = theirs.status === 'ready' ? theirs.listing.userId : undefined;
  const given = useListing(mineId);
  const match = useSwapMatchState(mineId ? undefined : me, owner, listingId);
  const chat = useChatAbout(listingId, owner, me);
  const mine = given.status === 'ready' ? given.listing : match.mine;

  if (chat.status === 'offered')
    return <Redirect href={{ pathname: '/conversations/[id]', params: { id: chat.id } }} />;
  if (
    chat.status === 'loading' ||
    theirs.status === 'loading' ||
    (mineId ? given.status === 'loading' : match.loading)
  )
    return <LoadingSwap />;
  // One of the games is gone: the page of theirs says what's left.
  if (
    theirs.status !== 'ready' ||
    !mine ||
    mine.status !== 'active' ||
    theirs.listing.status !== 'active'
  )
    return <Redirect href={{ pathname: '/listings/[id]', params: { id: listingId } }} />;
  return <Ready theirs={theirs.listing} mine={mine} />;
}

function Ready({ theirs, mine }: { theirs: Listing; mine: Listing }) {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const browsing = useBrowsingLocation((s) => s.location);
  const { distance } = useListingLabels(listingToTile(theirs, browsing, currentLanguage()));
  const owner = usePublicProfile(theirs.userId);
  const profile = owner.status === 'ready' ? owner.profile : undefined;
  const [sending, setSending] = useState(false);

  const send = async () => {
    setSending(true);
    try {
      const { conversationId } = await startConversation({
        listingId: theirs.id,
        opener: 'offer',
        offer: { itemsFrom: [mine.id], itemsTo: [theirs.id], cashAgorot: 0 },
      });
      void registerForPush(true);
      router.replace({ pathname: '/conversations/[id]', params: { id: conversationId } });
    } catch (error) {
      const reason = offerErrorKey(error, true);
      toast.show(
        t(reason),
        'error',
        canRetryOffer(reason) ? { retry: () => void send() } : undefined,
      );
      setSending(false);
    }
  };

  return (
    <FormScreen
      testID="ready-swap"
      footer={
        <Button
          size="lg"
          fullWidth
          label={t('offers.composer.send')}
          loading={sending}
          onPress={() => void send()}
          testID="ready-send"
        />
      }
    >
      <PersonLink
        uid={theirs.userId}
        className="flex-row items-center gap-3 rounded-card border-[3px] border-border bg-surface p-3"
        testID="ready-person"
      >
        <Avatar uid={theirs.userId} profile={profile} size={48} />
        <View className="flex-1">
          <Text className="font-medium" numberOfLines={1}>
            {isolate(profile?.username ?? t('chat.someone'))}
          </Text>
          {distance ? (
            <Text variant="caption" tone="secondary">
              {distance}
            </Text>
          ) : null}
        </View>
      </PersonLink>
      <View className="flex-row items-start justify-center gap-3">
        <Side title={t('matches.give')} listing={mine} testID="ready-give" />
        <View className="mt-24">
          <Sign name="swap" size={44} />
        </View>
        <Side title={t('matches.get')} listing={theirs} testID="ready-get" />
      </View>
    </FormScreen>
  );
}

/** One of the two games; a press opens its page, with the photos, and back comes here. */
function Side({ title, listing, testID }: { title: string; listing: Listing; testID: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}: ${listing.gameTitle}`}
      onPress={() => router.push({ pathname: '/listings/[id]', params: { id: listing.id } })}
      className="items-center gap-1.5 active:opacity-80"
      style={{ width: COVER }}
      testID={testID}
    >
      <Text className="font-display text-[21px]" tone="secondary">
        {title}
      </Text>
      <GameCover game={coverOf(listing)} width={COVER} />
      <Text className="text-center font-medium" numberOfLines={2}>
        {isolate(listing.gameTitle)}
      </Text>
      <Text variant="caption" tone="secondary">
        {t(`listings.condition.${listing.condition}`)}
      </Text>
    </Pressable>
  );
}
