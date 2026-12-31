import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import {
  listingMachine,
  PLATFORMS,
  type ListingStatus,
  type ManageListingAction,
} from '@weloot/shared';

import { Badge, Button, Card, CaseStrip, Text, type BadgeTone, useToast } from '@/components';
import { coverUrl } from '@/features/catalog/igdbImages';
import { addOwned } from '@/features/library/libraryApi';
import { ListedSwitch } from '@/features/library/ListedSwitch';
import { useMyConversations } from '@/features/offers/offersApi';
import { shareListing } from '@/features/share/share';
import { usePublicProfile } from '@/features/profile/usePublicProfile';
import { currentLanguage, formatPrice } from '@/i18n';

import { manageListing } from './myListings';
import { useThumbUrl } from './usePhotoUrls';
import type { Listing } from './useListing';

/** The game is still the user's: not swapped, sold or taken down. */
export const isLive = ({ status }: Pick<Listing, 'status'>) =>
  status !== 'traded' && status !== 'sold' && status !== 'removed';

const STATUS_TONE: Record<ListingStatus, BadgeTone> = {
  draft: 'neutral',
  active: 'success',
  paused: 'warning',
  reserved: 'primary',
  traded: 'neutral',
  sold: 'neutral',
  removed: 'neutral',
};

/**
 * A game of the user's that's listed, in their library (#17, #233): the switch that lists it or not, its page, and what can be done
 * with it now (from the state machine): photos, Swapped/Sold ("Who with?") and taking it down.
 */
export function MyListing({ listing, managing = false }: { listing: Listing; managing?: boolean }) {
  const { t } = useTranslation();
  const router = useRouter();
  const language = currentLanguage();
  const [open, setOpen] = useState(managing);
  const trade = listing.isForTrade ? t('listings.form.forTrade') : null;
  const price =
    listing.isForSale && listing.askingPriceAgorot !== undefined
      ? formatPrice(listing.askingPriceAgorot, language)
      : null;
  const terms =
    trade && price ? t('library.either', { a: trade, b: price }) : (trade ?? price ?? '');
  const closed = !isLive(listing);
  const photo = useThumbUrl(listing.photoPaths[0]);
  const toast = useToast();
  // The switch moves at once: it shows what was asked for until the listing itself changes.
  const changed = listing.updatedAt?.toMillis();
  const [asked, setAsked] = useState<{ on: boolean; changed: number | undefined } | null>(null);
  const waiting = asked !== null && asked.changed === changed;
  const change = (on: boolean, done?: () => void) => {
    setAsked({ on, changed });
    manageListing({ listingId: listing.id, action: on ? 'resume' : 'pause' }).then(done, () => {
      setAsked(null);
      toast.show(t('listings.mine.changeFailed'), 'error', { retry: () => change(on, done) });
    });
  };
  const list = (on: boolean) =>
    change(on, () =>
      toast.show(on ? t('library.listedAgain', { terms }) : t('library.hidden'), 'success', {
        title: listing.gameTitle,
        undo: () => change(!on),
      }),
    );

  return (
    <Card className="overflow-hidden" testID={`my-listing-${listing.id}`}>
      <View className="flex-row items-center gap-3 p-3">
        <View className="h-[104px] w-16 overflow-hidden rounded-[10px] bg-surface-raised">
          <CaseStrip label={PLATFORMS[listing.platform].label} />
          {photo || listing.coverImageId ? (
            <Image
              source={photo ?? coverUrl(listing.coverImageId ?? '', 'cover_big')}
              style={{ width: '100%', flex: 1 }}
              contentFit="cover"
            />
          ) : null}
        </View>
        <View className="flex-1 gap-2">
          <View className="gap-0.5">
            <Text className="font-medium" numberOfLines={2}>
              {listing.gameTitle}
            </Text>
            <View className="flex-row flex-wrap items-center gap-1.5">
              {listing.status === 'active' || listing.status === 'paused' ? null : (
                <Badge
                  tone={STATUS_TONE[listing.status]}
                  label={t(`listings.status.${listing.status}`)}
                />
              )}
            </View>
            {listing.status === 'active' || listing.status === 'paused' ? (
              <ListedSwitch
                title={listing.gameTitle}
                on={waiting ? asked.on : listing.status === 'active'}
                terms={terms}
                busy={waiting}
                onChange={list}
                testID={`listed-${listing.id}`}
              />
            ) : closed ? null : (
              <Text tone="accent">{t('library.listed', { terms })}</Text>
            )}
          </View>
          {closed ? null : (
            <View className="flex-row gap-2">
              <Button
                variant="secondary"
                label={t('library.toListing')}
                onPress={() =>
                  router.push({ pathname: '/listings/[id]', params: { id: listing.id } })
                }
                className="flex-1"
                testID={`to-listing-${listing.id}`}
              />
              <Button
                variant="secondary"
                label={t('library.manage')}
                onPress={() => setOpen(!open)}
                testID={`manage-${listing.id}`}
              />
            </View>
          )}
        </View>
      </View>
      {open && !closed ? <ListingActions listing={listing} /> : null}
    </Card>
  );
}

type Pending = 'closeTraded' | 'closeSold' | 'remove' | null;

function ListingActions({ listing }: { listing: Listing }) {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<ManageListingAction | null>(null);
  const [confirming, setConfirming] = useState<Pending>(null);
  const can = (action: ManageListingAction) => listingMachine.canTransition(listing.status, action);
  const allowed = {
    swapped: listing.isForTrade && can('closeTraded'),
    sold: listing.isForSale && can('closeSold'),
    remove: can('remove'),
  };
  const open = listing.status === 'active' || listing.status === 'paused';

  const run = async (action: ManageListingAction, partner?: WhoWith) => {
    setBusy(action);
    try {
      await manageListing({
        listingId: listing.id,
        action,
        ...(action === 'closeTraded' || action === 'closeSold'
          ? {
              closedWith: partner
                ? {
                    kind: 'deal' as const,
                    userId: partner.uid,
                    conversationId: partner.conversationId,
                  }
                : { kind: 'outside' as const },
            }
          : {}),
      });
      setConfirming(null);
      // Taken down, not gone: the user still has the game.
      if (action === 'remove') {
        const { userId, igdbGameId, platform, gameTitle, coverImageId } = listing;
        addOwned(userId, { igdbGameId, platform, gameTitle, coverImageId }).catch(() =>
          toast.show(t('library.saveFailed'), 'error'),
        );
      }
    } catch {
      toast.show(t('listings.mine.changeFailed'), 'error');
    } finally {
      setBusy(null);
    }
  };

  if (confirming) {
    const closing = confirming !== 'remove';
    return (
      <View className="gap-3 border-t border-border p-3" testID="confirm-panel">
        <Text className="font-medium">
          {t(closing ? 'listings.mine.whoWith' : 'listings.mine.removeConfirm')}
        </Text>
        {closing ? (
          <Text variant="caption" tone="muted">
            {t('listings.mine.whoWithHint')}
          </Text>
        ) : null}
        {closing ? (
          <WhoWithChoices
            listing={listing}
            disabled={busy !== null}
            onPick={(partner) => void run(confirming, partner)}
          />
        ) : null}
        <Button
          variant={closing ? 'secondary' : 'danger'}
          label={t(closing ? 'listings.mine.outside' : 'listings.mine.remove')}
          loading={busy === confirming}
          onPress={() => void run(confirming)}
          testID="confirm-action"
        />
        <Button
          variant="ghost"
          label={t('listings.mine.cancel')}
          onPress={() => setConfirming(null)}
        />
      </View>
    );
  }

  return (
    <View className="flex-row flex-wrap gap-2 border-t border-border p-3" testID="listing-actions">
      {open ? (
        <Button
          variant="secondary"
          label={t('listings.mine.edit')}
          onPress={() =>
            router.push({ pathname: '/listings/[id]/edit', params: { id: listing.id } })
          }
          testID="action-edit"
        />
      ) : null}
      {open ? (
        <Button
          variant="secondary"
          label={t('listings.mine.photos')}
          onPress={() =>
            router.push({ pathname: '/listings/[id]/photos', params: { id: listing.id } })
          }
          testID="action-photos"
        />
      ) : null}
      {listing.status === 'active' ? (
        <Button
          variant="secondary"
          label={t('share.listing')}
          onPress={() => void shareListing(listing, (v) => t('share.mineText', v), 'my_listings')}
          testID="action-share"
        />
      ) : null}
      {allowed.swapped ? (
        <Button
          label={t('listings.mine.swapped')}
          onPress={() => setConfirming('closeTraded')}
          testID="action-swapped"
        />
      ) : null}
      {allowed.sold ? (
        <Button
          label={t('listings.mine.sold')}
          onPress={() => setConfirming('closeSold')}
          testID="action-sold"
        />
      ) : null}
      {allowed.remove ? (
        <Button
          variant="ghost"
          label={t('listings.mine.remove')}
          onPress={() => setConfirming('remove')}
          testID="action-remove"
        />
      ) : null}
    </View>
  );
}

type WhoWith = { uid: string; conversationId: string };
const RECENT_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * "Who with?" (PRD W6): the counterpart of an open deal on this listing first, then people the owner chatted with
 * about it in the last 30 days. Picking one also confirms the swap on their deal (trade counts need both).
 */
function WhoWithChoices({
  listing,
  disabled,
  onPick,
}: {
  listing: Listing;
  disabled: boolean;
  onPick: (partner: WhoWith) => void;
}) {
  const conversations = useMyConversations(listing.userId);
  // Fixed per mount: "the last 30 days" as of opening this panel.
  const [since] = useState(() => Date.now() - RECENT_MS);
  if (!conversations) return null;
  const about = conversations.filter(
    (c) =>
      c.listingId === listing.id ||
      (c.deal?.itemsOwner ?? []).includes(listing.id) ||
      (c.deal?.itemsOther ?? []).includes(listing.id),
  );
  const openDeal = (c: (typeof about)[number]) =>
    c.deal?.status === 'agreed' || c.deal?.status === 'awaiting_confirmation';
  const choices = [
    ...about.filter(openDeal),
    ...about.filter((c) => !openDeal(c) && c.updatedAt.toMillis() >= since),
  ];
  return (
    <View className="gap-2" testID="who-with">
      {choices.map((c) => {
        const uid = c.participants.find((p) => p !== listing.userId) ?? '';
        return (
          <Partner
            key={c.id}
            uid={uid}
            dealOn={openDeal(c)}
            disabled={disabled}
            onPress={() => onPick({ uid, conversationId: c.id })}
          />
        );
      })}
    </View>
  );
}

function Partner({
  uid,
  dealOn,
  disabled,
  onPress,
}: {
  uid: string;
  dealOn: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const profile = usePublicProfile(uid);
  const name = profile.status === 'ready' ? profile.profile.username : t('chat.someone');
  return (
    <Button
      variant={dealOn ? 'primary' : 'secondary'}
      label={t(dealOn ? 'listings.mine.withDeal' : 'listings.mine.withChat', { name })}
      disabled={disabled}
      onPress={onPress}
      testID={`who-${uid}`}
    />
  );
}
