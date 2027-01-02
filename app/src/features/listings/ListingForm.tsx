import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch, View } from 'react-native';

import {
  ASKING_PRICE_MAX_AGOROT,
  ASKING_PRICE_MIN_AGOROT,
  CONDITIONS,
  isWholeShekelAmount,
  PLATFORMS,
  shekelsToAgorot,
  type Condition,
  type SwapWish,
} from '@weloot/shared';

import { Button, Card, Chip, ConsoleName, FormScreen, Input, Text, useToast } from '@/components';
import { coverUrl } from '@/features/catalog/igdbImages';
import { LocationPicker } from '@/features/location/LocationPicker';
import { isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

import { stashWishes } from './stashWishes';
import { SwapForPicker } from './SwapForPicker';
import { useAddDraft } from './addDraft';
import { editListing, newListingId, publishErrorReason, publishListing } from './listingsApi';
import { PUBLISH_ERROR_KEYS } from './publishErrors';
import type { Listing } from './useListing';

/**
 * Add flow, steps 2–3 (PRD W2): where you swap from (a saved address; only its area is published), condition,
 * case, trade and/or sale with a price, and notes. Publishing goes through the server; the request ID makes a
 * double tap create one listing. With `editing`, the same questions correct a published listing (#278).
 */
export function ListingForm({ uid, editing }: { uid: string; editing?: Listing }) {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const draftGame = useAddDraft((s) => s.game);
  const draftPlatform = useAddDraft((s) => s.platform);
  const game = editing
    ? {
        igdbGameId: editing.igdbGameId,
        title: editing.gameTitle,
        coverImageId: editing.coverImageId,
        platforms: [editing.platform],
      }
    : draftGame;
  const platform = editing?.platform ?? draftPlatform;
  /** From the short sheet, when it led here. */
  const [filled] = useState(() =>
    editing ? { ...editing, price: priceOf(editing) } : useAddDraft.getState().filled,
  );
  const [requestId] = useState(newListingId);
  const [locationId, setLocationId] = useState<string | undefined>();
  const [condition, setCondition] = useState<Condition | null>(filled?.condition ?? null);
  const [hasCase, setHasCase] = useState(filled?.hasCase ?? true);
  const [alsoXboxOne, setAlsoXboxOne] = useState(false);
  const askXboxOne = platform === 'xbox_series' && game?.platforms.includes('xbox_one');
  const [isForTrade, setIsForTrade] = useState(filled?.isForTrade ?? true);
  const [isForSale, setIsForSale] = useState(filled?.isForSale ?? false);
  const [price, setPrice] = useState(filled?.price ?? '');
  const [swapFor, setSwapFor] = useState<SwapWish[]>(editing?.swapFor ?? []);
  const [openToOffers, setOpenToOffers] = useState(editing?.openToOffers ?? true);
  // Listing a game in the middle of an offer: what to get for it is already being agreed.
  const [quick] = useState(() => !editing && useAddDraft.getState().quick);
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | undefined>();

  if (!game || !platform) return null;

  const shekels = Number.parseInt(price, 10);
  const priceAgorot = Number.isNaN(shekels) ? undefined : shekelsToAgorot(shekels);
  const priceValid =
    !isForSale ||
    (/^\d+$/.test(price) &&
      isWholeShekelAmount(priceAgorot, ASKING_PRICE_MIN_AGOROT, ASKING_PRICE_MAX_AGOROT));
  const canPublish =
    (editing !== undefined || locationId !== undefined) &&
    condition !== null &&
    (isForTrade || isForSale) &&
    priceValid &&
    !publishing;

  const missing = [
    !editing && locationId === undefined ? t('listings.form.missing.location') : null,
    condition === null ? t('listings.form.missing.condition') : null,
    !isForTrade && !isForSale ? t('listings.form.missing.availability') : null,
    !priceValid ? t('listings.form.missing.price') : null,
  ].filter((item): item is string => item !== null);

  const publish = async () => {
    if (!canPublish || !condition) return;
    const terms = {
      condition,
      hasCase,
      notes: notes.trim(),
      isForTrade,
      isForSale,
      ...(isForSale ? { askingPriceAgorot: priceAgorot } : {}),
      ...(isForTrade && swapFor.length > 0 ? { swapFor: swapFor.map(asked), openToOffers } : {}),
    };
    setPublishing(true);
    setError(undefined);
    try {
      if (editing) {
        await editListing({ listingId: editing.id, changes: terms });
        if (isForTrade) stashWishes(uid, swapFor);
        const undo = () => {
          editListing({ listingId: editing.id, changes: termsOf(editing) }).catch(() =>
            toast.show(t('listings.mine.changeFailed'), 'error', { retry: undo }),
          );
        };
        toast.show(t('listings.form.saved'), 'success', { title: editing.gameTitle, undo });
        router.back();
        return;
      }
      if (!locationId) return;
      const listingId = await publishListing({
        requestId,
        locationId,
        listing: {
          igdbGameId: game.igdbGameId,
          platform,
          ...(askXboxOne && alsoXboxOne ? { alsoXboxOne: true } : {}),
          ...terms,
        },
      });
      if (isForTrade) stashWishes(uid, swapFor);
      if (useAddDraft.getState().quick) {
        // Quick Add: back to the offer composer (details + identify), which picks the new listing up.
        useAddDraft.getState().finishQuick(listingId);
        router.dismiss(2);
        return;
      }
      router.replace({ pathname: '/add/done', params: { listingId } });
    } catch (e) {
      const reason = publishErrorReason(e);
      setError(
        t(
          PUBLISH_ERROR_KEYS[reason ?? ''] ??
            (editing ? 'listings.mine.changeFailed' : 'listings.errors.publishFailed'),
        ),
      );
      setPublishing(false);
    }
  };

  return (
    <FormScreen
      testID="listing-form"
      footer={
        <>
          {error ? (
            <Text tone="danger" accessibilityLiveRegion="polite" testID="publish-error">
              {error}
            </Text>
          ) : null}
          {missing.length > 0 ? (
            <Text variant="caption" tone="secondary" testID="publish-missing">
              {t('listings.form.missing.title', { items: missing.join(', ') })}
            </Text>
          ) : null}

          <Button
            size="lg"
            fullWidth
            label={t(editing ? 'listings.form.save' : 'listings.form.publish')}
            loading={publishing}
            disabled={!canPublish}
            onPress={() => void publish()}
            testID="publish"
          />
        </>
      }
    >
      <Card className="flex-row items-center gap-3 p-3">
        <View className="h-20 w-14 overflow-hidden rounded-button bg-surface-raised">
          {game.coverImageId ? (
            <Image
              source={coverUrl(game.coverImageId, 'cover_small')}
              style={{ width: '100%', height: '100%' }}
              contentFit="cover"
            />
          ) : null}
        </View>
        <View className="flex-1 gap-1">
          <Text variant="subheading" numberOfLines={2}>
            {game.title}
          </Text>
          <ConsoleName label={PLATFORMS[platform].label} />
        </View>
      </Card>

      {editing ? (
        <Button
          variant="secondary"
          className="self-start"
          label={t('listings.mine.photos')}
          onPress={() =>
            router.push({ pathname: '/listings/[id]/photos', params: { id: editing.id } })
          }
          testID="edit-photos"
        />
      ) : (
        <Section title={t('listings.form.location')} hint={t('listings.form.locationHint')}>
          <LocationPicker
            uid={uid}
            selectedId={locationId}
            onSelect={(item) => setLocationId(item.id)}
            autoSelectFirst={(id) => setLocationId((current) => current ?? id)}
          />
        </Section>
      )}

      <Section title={t('listings.form.condition')}>
        <View className="flex-row flex-wrap gap-2">
          {CONDITIONS.map((c) => (
            <Chip
              key={c}
              label={t(`listings.condition.${c}`)}
              selected={condition === c}
              onPress={() => setCondition(c)}
              testID={`condition-${c}`}
            />
          ))}
        </View>
      </Section>

      <View className="flex-row items-center justify-between">
        <Text>{t('listings.form.hasCase')}</Text>
        <Switch
          value={hasCase}
          onValueChange={setHasCase}
          trackColor={{ true: colors.primary, false: colors.border }}
          thumbColor={colors['text-primary']}
          accessibilityLabel={t('listings.form.hasCase')}
          testID="has-case"
        />
      </View>

      {askXboxOne ? (
        <View className="flex-row items-center justify-between gap-3">
          <View className="flex-1">
            <Text>{t('listings.form.alsoXboxOne')}</Text>
            <Text variant="caption" tone="muted">
              {t('listings.form.alsoXboxOneHint')}
            </Text>
          </View>
          <Switch
            value={alsoXboxOne}
            onValueChange={setAlsoXboxOne}
            trackColor={{ true: colors.primary, false: colors.border }}
            thumbColor={colors['text-primary']}
            accessibilityLabel={t('listings.form.alsoXboxOne')}
            testID="also-xbox-one"
          />
        </View>
      ) : null}

      <Section title={t('listings.form.availability')} hint={t('listings.form.availabilityHint')}>
        <View className="flex-row gap-2">
          <Chip
            label={t('listings.form.forTrade')}
            selected={isForTrade}
            onPress={() => setIsForTrade((v) => !v)}
            testID="for-trade"
          />
          <Chip
            label={t('listings.form.forSale')}
            selected={isForSale}
            onPress={() => setIsForSale((v) => !v)}
            testID="for-sale"
          />
        </View>
        {isForSale ? (
          <Input
            label={t('listings.form.price', { currency: isolate('₪') })}
            placeholder={t('listings.form.pricePlaceholder')}
            value={price}
            onChangeText={(value) => setPrice(value.replace(/[^\d]/g, ''))}
            keyboardType="number-pad"
            maxLength={4}
            error={price !== '' && !priceValid ? t('listings.form.priceInvalid') : undefined}
            helper={t('listings.form.priceHint')}
            testID="price-input"
          />
        ) : null}
      </Section>

      {isForTrade && !quick ? (
        <SwapForPicker
          uid={uid}
          igdbGameId={game.igdbGameId}
          platform={platform}
          chosen={swapFor}
          onChange={setSwapFor}
          openToOffers={openToOffers}
          onOpenToOffers={setOpenToOffers}
        />
      ) : null}

      <Input
        label={t('listings.form.notes')}
        placeholder={t('listings.form.notesPlaceholder')}
        value={notes}
        onChangeText={setNotes}
        multiline
        maxLength={300}
        helper={t('listings.form.notesHint', { count: notes.length })}
        testID="notes-input"
      />
    </FormScreen>
  );
}

/** A game wanted in return, as the server takes it: it looks the title up itself. */
const asked = ({ igdbGameId, platform }: SwapWish) => ({
  igdbGameId,
  ...(platform ? { platform } : {}),
});

const priceOf = ({ askingPriceAgorot }: Listing) =>
  askingPriceAgorot === undefined ? '' : String(askingPriceAgorot / 100);

/** What the listing said before, for "Undo". */
const termsOf = (listing: Listing) => ({
  condition: listing.condition,
  hasCase: listing.hasCase,
  notes: listing.notes,
  isForTrade: listing.isForTrade,
  isForSale: listing.isForSale,
  ...(listing.askingPriceAgorot === undefined
    ? {}
    : { askingPriceAgorot: listing.askingPriceAgorot }),
  swapFor: listing.swapFor.map(asked),
  openToOffers: listing.openToOffers,
});

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <View className="gap-2">
      <View className="gap-0.5">
        <Text variant="label" tone="secondary">
          {title}
        </Text>
        {hint ? (
          <Text variant="caption" tone="muted">
            {hint}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}
