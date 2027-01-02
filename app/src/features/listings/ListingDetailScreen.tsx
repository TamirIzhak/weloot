import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PLATFORMS } from '@weloot/shared';

import {
  Badge,
  Button,
  Card,
  ConsoleName,
  EmptyState,
  ErrorState,
  GameIcon,
  IconButton,
  mediumIcon,
  Skeleton,
  Text,
  type GameIconName,
  SwapIcon,
  LoadingGame,
} from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { useRequireAuth } from '@/features/auth/authGate';
import { coverUrl } from '@/features/catalog/igdbImages';
import { Avatar } from '@/features/profile/Avatar';
import { PersonLink } from '@/features/profile/PersonLink';
import { usePublicProfile } from '@/features/profile/usePublicProfile';
import { askedFor } from '@/features/offers/askedFor';
import { useActiveListingsOf, useChatAbout } from '@/features/offers/offersApi';
import { shareListing } from '@/features/share/share';
import { MAP_AVAILABLE } from '@/features/search/mapStyle';
import { useSwapMatch } from '@/features/matches/useSwapMatch';
import { useWantToggle } from '@/features/wantlist/useWantToggle';
import { WantButton } from '@/features/wantlist/WantButton';
import {
  currentLanguage,
  formatDate,
  formatMonthYear,
  formatNumber,
  formatPrice,
  isolate,
} from '@/i18n';
import { colors } from '@/theme/tokens';

import { AboutGame } from './AboutGame';
import { SoftCover } from '@/features/catalog/SoftCover';
import { PhotoPager } from './PhotoPager';
import { PhotoViewer } from './PhotoViewer';
import { SwapForCard } from './SwapForCard';
import { usePlace } from './usePlace';
import { useGameDetails } from './useGameDetails';
import { useListing, type Listing } from './useListing';
import { usePhotoUrls } from './usePhotoUrls';

/**
 * Game page (PRD W5/§9-C, #19): everything a listing holds, for guests too (photos or cover, condition, case,
 * notes, trade/price, area and distance), the owner's trust signals, and Report. Offer / question buttons arrive
 * with #24, sharing with #50.
 */
export function ListingDetailScreen({ listingId }: { listingId: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const state = useListing(listingId);
  const auth = useAuth();

  if (state.status === 'loading') {
    return <LoadingGame testID="listing-loading" />;
  }
  if (state.status === 'error') {
    return <ErrorState title={t('listings.detail.loadFailed')} className="m-4" />;
  }
  // Others can't read a paused or closed listing (rules); a cached copy mustn't show it either.
  const own =
    state.status === 'ready' &&
    auth.status === 'signedIn' &&
    auth.user.uid === state.listing.userId;
  if (state.status === 'missing' || (state.listing.status !== 'active' && !own)) {
    return (
      <EmptyState
        title={t('listings.detail.goneTitle')}
        body={t('listings.detail.goneBody')}
        primaryAction={{
          label: t('listings.detail.searchOthers'),
          onPress: () => router.replace('/search'),
        }}
        className="m-4"
        testID="listing-gone"
      />
    );
  }
  return <ListingDetail listing={state.listing} />;
}

function ListingDetail({ listing }: { listing: Listing }) {
  const { t } = useTranslation();
  const router = useRouter();
  const language = currentLanguage();
  const auth = useAuth();
  const requireAuth = useRequireAuth();
  const own = auth.status === 'signedIn' && auth.user.uid === listing.userId;
  const editable = listing.status === 'active' || listing.status === 'paused';
  const want = useWantToggle();
  const details = useGameDetails(listing.igdbGameId);
  const marked = want.isMarked(listing);
  const gameWanted = !own && !marked && want.isWanted(listing.igdbGameId, listing.platform);
  const viewer = auth.status === 'signedIn' && !own ? auth.user.uid : undefined;
  // A copy that's only for sale isn't half of a swap, also when its owner has others that are.
  const match = useSwapMatch(listing.isForTrade ? viewer : undefined, listing.userId, listing.id);
  // Or a game of mine that this listing asks for by name (#173).
  const mine = useActiveListingsOf(listing.swapFor.length > 0 ? viewer : undefined);
  const theyWant = match ?? askedFor(listing, mine);

  const { area, distance } = usePlace(listing);
  const place = distance ? `${area} · ${distance}` : area;
  const price =
    listing.isForSale && listing.askingPriceAgorot !== undefined
      ? formatPrice(listing.askingPriceAgorot, language)
      : null;

  return (
    <View className="flex-1">
      <ScrollView contentContainerClassName="gap-4 pb-12" testID="listing-detail">
        <Gallery listing={listing} />
        <View className="gap-4 px-4">
          <View className="gap-2">
            <View className="flex-row items-start justify-between gap-3">
              <Text variant="title" className="flex-1">
                {listing.gameTitle}
              </Text>
              {own ? (
                <View className="flex-row gap-2" testID="listing-own">
                  {editable ? (
                    <IconButton
                      sign="edit"
                      label={t('listings.mine.edit')}
                      onPress={() =>
                        router.push({ pathname: '/listings/[id]/edit', params: { id: listing.id } })
                      }
                      testID="listing-edit"
                    />
                  ) : null}
                  <IconButton
                    sign="more"
                    label={t('library.more')}
                    onPress={() =>
                      router.push({
                        pathname: '/me/[section]',
                        params: { section: 'library', manage: listing.id },
                      })
                    }
                    testID="listing-more"
                  />
                </View>
              ) : (
                <>
                  <IconButton
                    sign="share"
                    label={t('share.listing')}
                    onPress={() =>
                      void shareListing(listing, (v) => t('share.listingText', v), 'game_page')
                    }
                    testID="listing-share"
                  />
                  <WantButton
                    labelled
                    wanted={marked}
                    title={listing.gameTitle}
                    onPress={() => want.toggleOffer(listing)}
                    testID="listing-want"
                  />
                </>
              )}
            </View>
            <View className="flex-row flex-wrap items-center gap-1.5">
              <GameIcon name={mediumIcon(listing.platform)} color={colors['text-secondary']} />
              <ConsoleName label={PLATFORMS[listing.platform].label} />
              {listing.hasPhotos ? (
                <Badge tone="accent" label={t('listings.photos.badge')} />
              ) : null}
              {listing.status !== 'active' ? (
                <Badge tone="warning" label={t(`listings.status.${listing.status}`)} />
              ) : null}
            </View>
            {gameWanted ? (
              <Text variant="caption" tone="secondary" testID="listing-game-wanted">
                {t('wantlist.gameWanted')}
              </Text>
            ) : null}
            <View className="gap-1" testID="listing-offer">
              {price ? (
                <Text variant="title" tone="accent">
                  {price}
                </Text>
              ) : null}
              {listing.isForTrade ? (
                <View className="flex-row items-center gap-2">
                  <GameIcon name="trade" size={price ? 20 : 26} />
                  <Text variant={price ? 'body' : 'title'} tone={price ? 'primary' : 'accent'}>
                    {t(price ? 'listings.detail.orTrade' : 'listings.form.forTrade')}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          <SwapForCard listing={listing} />

          {theyWant && listing.isForTrade ? (
            <Card className="flex-row items-center gap-3 border-primary p-4" testID="listing-match">
              {match ? <SwapIcon size={34} /> : <GameIcon name="trade" size={30} />}
              <View className="flex-1">
                <Text variant="subheading" tone="accent">
                  {t(match ? 'listings.detail.matchTitle' : 'listings.swapFor.youHaveIt')}
                </Text>
                <Text>{t('listings.tile.wantsYours', { title: theyWant.gameTitle })}</Text>
              </View>
            </Card>
          ) : null}

          <View className="gap-2">
            <View className="flex-row flex-wrap gap-2.5">
              {details?.ageRating ? (
                <Fact
                  sign={<AgeSign age={details.ageRating.minAge} />}
                  label={t('listings.detail.ageFrom', {
                    age: formatNumber(details.ageRating.minAge, language),
                  })}
                  value={isolate(`${details.ageRating.system} ${details.ageRating.label}`)}
                  testID="listing-age"
                />
              ) : null}
              <Fact
                icon={listing.condition}
                label={t('listings.form.condition')}
                value={t(`listings.condition.${listing.condition}`)}
              />
              {listing.genres[0] ? (
                <Fact
                  icon={listing.genres[0]}
                  label={t('listings.detail.genre')}
                  value={listing.genres
                    .slice(0, 2)
                    .map((genre) => t(`genres.${genre}`))
                    .join(', ')}
                />
              ) : null}
              <Fact
                icon="case"
                label={t('listings.detail.case')}
                value={t(listing.hasCase ? 'listings.detail.caseYes' : 'listings.detail.caseNo')}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${place}. ${t('listings.map.show')}`}
              disabled={!MAP_AVAILABLE}
              onPress={() =>
                router.push({ pathname: '/listings/[id]/map', params: { id: listing.id } })
              }
              className="min-h-16 flex-row items-center gap-3 rounded-card border-2 border-border bg-surface px-3 py-2.5 active:bg-surface-raised"
              testID="listing-place"
            >
              <GameIcon name="distance" size={26} />
              <Text className="flex-1 font-medium">{place}</Text>
              {MAP_AVAILABLE ? (
                <Text variant="subheading" tone="accent">
                  {t('listings.map.show')}
                </Text>
              ) : null}
            </Pressable>
            <Text variant="caption" tone="secondary">
              {t('listings.detail.listedOn', {
                date: formatDate(listing.createdAt.toMillis(), language),
              })}
            </Text>
          </View>

          {details?.summary ? <AboutGame summary={details.summary} /> : null}

          {listing.notes ? (
            <View className="gap-1.5">
              <Text variant="label" tone="secondary">
                {t('listings.detail.notes')}
              </Text>
              <Text testID="listing-notes">{listing.notes}</Text>
            </View>
          ) : null}

          <OwnerCard uid={listing.userId} />

          {own ? null : (
            <Button
              variant="ghost"
              label={t('listings.detail.report')}
              onPress={() =>
                requireAuth('report', () =>
                  router.push({ pathname: '/listings/[id]/report', params: { id: listing.id } }),
                )
              }
              testID="listing-report"
            />
          )}
        </View>
      </ScrollView>
      {own || listing.status !== 'active' ? null : (
        <Openers listingId={listing.id} ownerId={listing.userId} />
      )}
    </View>
  );
}

/**
 * Game page openers (PRD W5), always in reach at the bottom: "Make an offer" (primary) and "Ask a question", or the chat
 * once they asked. While an offer with this listing is open, only "Open chat". Both need an account and a verified phone (asked
 * once, PRD W1).
 */
function Openers({ listingId, ownerId }: { listingId: string; ownerId: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const auth = useAuth();
  const requireAuth = useRequireAuth();
  const chat = useChatAbout(
    listingId,
    ownerId,
    auth.status === 'signedIn' ? auth.user.uid : undefined,
  );
  if (chat.status === 'loading') return null;
  const openChat = (id: string) => router.push({ pathname: '/conversations/[id]', params: { id } });
  return (
    <View
      className="flex-row gap-2.5 border-t-[3px] border-border bg-surface px-4 pt-3"
      style={{ paddingBottom: Math.max(12, insets.bottom) }}
    >
      {chat.status === 'offered' ? (
        <Button
          size="lg"
          className="flex-1"
          label={t('offers.openChat')}
          onPress={() => openChat(chat.id)}
          testID="listing-open-chat"
        />
      ) : (
        <>
          <Button
            size="lg"
            className="flex-1 px-2"
            icon={<GameIcon name="trade" size={24} color={colors['on-primary']} />}
            label={t('offers.makeOffer')}
            onPress={() =>
              requireAuth('offer', () =>
                router.push({ pathname: '/offer/[listingId]', params: { listingId } }),
              )
            }
            testID="listing-make-offer"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(chat.id ? 'offers.openChat' : 'offers.askQuestion')}
            onPress={() =>
              requireAuth('question', () =>
                chat.id
                  ? openChat(chat.id)
                  : router.push({ pathname: '/listings/[id]/ask', params: { id: listingId } }),
              )
            }
            className="h-12 w-12 items-center justify-center rounded-button border-2 border-border active:bg-surface-raised"
            testID="listing-ask"
          >
            <Ionicons name="chatbox-outline" size={24} color={colors['text-primary']} />
          </Pressable>
        </>
      )}
    </View>
  );
}

/** One thing about the game, in a frame: two side by side, or the whole row when it's the last and alone. */
function Fact({
  icon,
  sign,
  label,
  value,
  testID,
}: {
  icon?: GameIconName;
  /** Drawn instead of an icon. */
  sign?: ReactNode;
  label: string;
  value: string;
  testID?: string;
}) {
  return (
    <View
      className="min-w-[46%] flex-1 flex-row items-center gap-2.5 rounded-card border-2 border-border bg-surface px-3 py-2.5"
      accessible
      accessibilityLabel={`${label}: ${value}`}
      testID={testID}
    >
      {icon ? <GameIcon name={icon} size={28} /> : sign}
      <View className="flex-1">
        <Text variant="caption" tone="secondary">
          {label}
        </Text>
        <Text className="font-medium" numberOfLines={2}>
          {value}
        </Text>
      </View>
    </View>
  );
}

/** The age as on the box, in our own frame: the rating boards' signs are trademarks. */
function AgeSign({ age }: { age: number }) {
  return (
    <View className="h-8 w-8 items-center justify-center rounded-lg bg-primary">
      <Text className="font-display text-[17px] leading-[20px] text-on-primary">{age}</Text>
    </View>
  );
}

/** The owner's real photos (swipe through), or the game's cover when there are none. */
function Gallery({ listing }: { listing: Listing }) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const photos = usePhotoUrls(listing.photoPaths, listing.updatedAt.toMillis());
  /** The picture shown over the whole screen. */
  const [open, setOpen] = useState<number | null>(null);
  const height = Math.round(width * 0.72);

  if (photos.length === 0) {
    return (
      <View className="items-center py-6" testID="listing-cover">
        {listing.coverImageId ? (
          <SoftCover coverImageId={listing.coverImageId} dim={0.4} fades />
        ) : null}
        <View
          className="overflow-hidden rounded-card border-2 border-border bg-surface-raised"
          style={{ width: height * 0.6, height: height * 0.85 }}
        >
          {listing.coverImageId ? (
            <Image
              source={coverUrl(listing.coverImageId, 'cover_big')}
              style={{ width: '100%', height: '100%' }}
              contentFit="cover"
              accessibilityLabel={t('listings.detail.coverLabel', { title: listing.gameTitle })}
            />
          ) : null}
        </View>
      </View>
    );
  }
  // The cover comes last: it says which game this is, the photos what state it's in.
  const images = listing.coverImageId
    ? [...photos, coverUrl(listing.coverImageId, 'cover_big')]
    : photos;
  return (
    <View testID="listing-gallery">
      <PhotoPager
        large
        count={images.length}
        width={width}
        height={height}
        renderPicture={(i) => (
          <Pressable
            accessibilityRole="imagebutton"
            accessibilityLabel={t('listings.detail.photoLabel', { n: i + 1, total: images.length })}
            onPress={() => setOpen(i)}
            className="flex-1"
            testID={`listing-photo-${i}`}
          >
            <Image
              source={images[i] ?? ''}
              style={{ width: '100%', height: '100%' }}
              contentFit={i < photos.length ? 'cover' : 'contain'}
            />
          </Pressable>
        )}
      />
      <PhotoViewer images={images} start={open} onClose={() => setOpen(null)} />
    </View>
  );
}

/** Who's offering it, with real trust signals only (PRD §1.2, W9): rating, completed trades, member since. */
function OwnerCard({ uid }: { uid: string }) {
  const { t } = useTranslation();
  const language = currentLanguage();
  const state = usePublicProfile(uid);
  if (state.status !== 'ready') {
    return state.status === 'loading' ? (
      <Skeleton className="h-20 w-full rounded-card" testID="owner-loading" />
    ) : null;
  }
  const { profile } = state;
  const rating =
    profile.ratingCount > 0
      ? t('listings.detail.rating', {
          avg: formatNumber(Math.round(profile.ratingAvg * 10) / 10, language),
          count: formatNumber(profile.ratingCount, language),
        })
      : t('listings.detail.noRatings');
  return (
    <PersonLink uid={uid} testID="owner-card">
      <Card className="flex-row items-center gap-3 p-4">
        <Avatar uid={uid} profile={profile} size={48} />
        <View className="flex-1 gap-0.5">
          <Text className="font-medium">{isolate(profile.username)}</Text>
          <Text variant="caption" tone="secondary">
            {rating}
          </Text>
          <Text variant="caption" tone="muted">
            {t('listings.detail.trustLine', {
              trades: formatNumber(profile.completedTrades, language),
              since: formatMonthYear(profile.createdAt.toMillis(), language),
            })}
          </Text>
        </View>
        <Ionicons
          name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
          size={20}
          color={colors['text-muted']}
        />
      </Card>
    </PersonLink>
  );
}
