import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  ASKING_PRICE_MAX_AGOROT,
  ASKING_PRICE_MIN_AGOROT,
  CONDITIONS,
  isWholeShekelAmount,
  shekelsToAgorot,
  type Condition,
  type PlatformKey,
} from '@weloot/shared';

import {
  Button,
  CaseStrip,
  Chip,
  Input,
  Segments,
  Text,
  useKeyboardSpace,
  useSave,
  useToast,
} from '@/components';
import { coverUrl } from '@/features/catalog/igdbImages';
import { addOwned } from '@/features/library/libraryApi';
import { useSavedLocations } from '@/features/location/savedLocations';
import { registerForPush } from '@/features/notifications/push';
import { isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

import { useAddDraft, type DraftGame } from './addDraft';
import { newListingId, publishErrorReason, publishListing } from './listingsApi';
import { manageListing } from './myListings';
import { PUBLISH_ERROR_KEYS } from './publishErrors';
import { PUBLISH_MODES, usePublishMode } from './publishMode';

/**
 * "How to list it?" (owner, 2026-12-31, from a mock-up): asked the first time a game is listed, since others see it.
 * Swap, a price or both, and what the server can't do without: its condition and an address. The rest is in the form.
 */
export function PublishSheet({
  uid,
  game,
  platform,
  onClose,
}: {
  uid: string;
  game: DraftGame;
  platform: PlatformKey;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardSpace();
  const toast = useToast();
  const save = useSave();
  const saved = useSavedLocations(uid);
  const lastMode = usePublishMode((s) => s.mode);
  const setLastMode = usePublishMode((s) => s.setMode);
  const [requestId] = useState(newListingId);
  const [mode, setMode] = useState(lastMode);
  const [price, setPrice] = useState('');
  const [condition, setCondition] = useState<Condition | null>(null);
  const [hasCase, setHasCase] = useState(true);
  const [chosen, setChosen] = useState<string | null>(null);
  /** Publish was tapped with something missing: it's pointed at. */
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  const places = saved.status === 'ready' ? saved.items : [];
  const place = places.find((item) => item.id === chosen) ?? places[0];
  const isForTrade = mode !== 'price';
  const isForSale = mode !== 'swap';
  const agorot = shekelsToAgorot(Number.parseInt(price || '0', 10));
  const priceOk =
    !isForSale || isWholeShekelAmount(agorot, ASKING_PRICE_MIN_AGOROT, ASKING_PRICE_MAX_AGOROT);

  const publish = async () => {
    if (!place || !condition || !priceOk) {
      setTried(true);
      return;
    }
    setBusy(true);
    try {
      const listingId = await publishListing({
        requestId,
        locationId: place.id,
        listing: {
          igdbGameId: game.igdbGameId,
          platform,
          condition,
          hasCase,
          notes: '',
          isForTrade,
          isForSale,
          ...(isForSale ? { askingPriceAgorot: agorot } : {}),
        },
      });
      setLastMode(mode);
      onClose();
      // Offers for the game arrive as pushes: ask now, if not asked yet.
      void registerForPush(true);
      const owned = {
        igdbGameId: game.igdbGameId,
        platform,
        gameTitle: game.title,
        coverImageId: game.coverImageId,
      };
      toast.show(t('library.published'), 'success', {
        title: game.title,
        // Taken down, not hidden: the next time asks again, so a wrong price doesn't stay.
        undo: () =>
          save(
            () => manageListing({ listingId, action: 'remove' }).then(() => addOwned(uid, owned)),
            t('listings.mine.changeFailed'),
          ),
      });
    } catch (e) {
      const reason = PUBLISH_ERROR_KEYS[publishErrorReason(e) ?? ''];
      setBusy(false);
      toast.show(
        t(reason ?? 'listings.errors.publishFailed'),
        'error',
        reason ? undefined : { retry: () => void publish() },
      );
    }
  };
  const more = () => {
    useAddDraft.getState().fill({ isForTrade, isForSale, price, condition, hasCase });
    router.replace('/add/details');
  };

  return (
    <View className="flex-1 justify-end bg-black/70" style={{ paddingBottom: keyboard }}>
      <Pressable
        className="flex-1"
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        onPress={onClose}
        testID="publish-backdrop"
      />
      <ScrollView
        className="shrink grow-0 rounded-t-3xl bg-surface-raised"
        contentContainerClassName="gap-4 px-5 pt-5"
        contentContainerStyle={{ paddingBottom: Math.max(16, insets.bottom + 8) }}
        keyboardShouldPersistTaps="handled"
        testID="publish-sheet"
      >
        <View className="flex-row items-center gap-3.5">
          <View className="h-[92px] w-[58px] overflow-hidden rounded-[10px] bg-surface">
            <CaseStrip platform={platform} />
            {game.coverImageId ? (
              <Image
                source={coverUrl(game.coverImageId, 'cover_big')}
                style={{ width: '100%', flex: 1 }}
                contentFit="cover"
              />
            ) : null}
          </View>
          <View className="flex-1 gap-1">
            <Text variant="heading">{t('publish.title')}</Text>
            <Text className="font-medium" numberOfLines={2}>
              {game.title}
            </Text>
          </View>
        </View>
        <Segments
          label={t('publish.title')}
          className="bg-bg"
          options={PUBLISH_MODES.map((key) => ({ key, label: t(`publish.${key}`) }))}
          value={mode}
          onChange={setMode}
          testID="publish-mode"
        />
        {isForSale ? (
          <Input
            label={t('listings.form.price', { currency: isolate('₪') })}
            placeholder={t('listings.form.pricePlaceholder')}
            value={price}
            onChangeText={(value) => setPrice(value.replace(/[^\d]/g, ''))}
            keyboardType="number-pad"
            maxLength={4}
            error={
              !priceOk && (tried || price.length > 1) ? t('listings.form.priceInvalid') : undefined
            }
            testID="publish-price"
          />
        ) : null}
        <View className="gap-2">
          <Text variant="label" tone={tried && !condition ? 'danger' : 'secondary'}>
            {t('listings.form.condition')}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {CONDITIONS.map((c) => (
              <Chip
                key={c}
                label={t(`listings.condition.${c}`)}
                selected={condition === c}
                onPress={() => setCondition(c)}
                testID={`publish-condition-${c}`}
              />
            ))}
          </View>
        </View>
        <View className="flex-row items-center justify-between">
          <Text>{t('listings.form.hasCase')}</Text>
          <Switch
            value={hasCase}
            onValueChange={setHasCase}
            trackColor={{ true: colors.primary, false: colors.border }}
            thumbColor={colors['text-primary']}
            accessibilityLabel={t('listings.form.hasCase')}
            testID="publish-case"
          />
        </View>
        {saved.status === 'loading' ? null : (
          <Places
            places={places}
            chosen={place?.id}
            missing={tried && !place}
            onChoose={setChosen}
          />
        )}
        <Button variant="ghost" label={t('publish.more')} onPress={more} testID="publish-more" />
        <View className="flex-row gap-2.5">
          <Button
            variant="secondary"
            size="lg"
            label={t('publish.notNow')}
            onPress={onClose}
            testID="publish-close"
          />
          <Button
            size="lg"
            className="flex-1"
            label={t('listings.form.publish')}
            loading={busy}
            onPress={() => void publish()}
            testID="publish-go"
          />
        </View>
      </ScrollView>
    </View>
  );
}

/** The saved addresses, by name; without one, a way to add it. */
function Places({
  places,
  chosen,
  missing,
  onChoose,
}: {
  places: { id: string; label: string }[];
  chosen: string | undefined;
  missing: boolean;
  onChoose: (id: string) => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <View className="gap-2">
      <Text variant="label" tone={missing ? 'danger' : 'secondary'}>
        {t('listings.form.location')}
      </Text>
      {places.length === 0 ? (
        <Button
          variant="secondary"
          className="self-start"
          label={t('location.picker.add')}
          icon={<Ionicons name="add" size={20} color={colors['text-primary']} />}
          onPress={() => router.push('/addresses/new')}
          testID="publish-add-address"
        />
      ) : (
        <View className="flex-row flex-wrap gap-2">
          {places.map((item) => (
            <Chip
              key={item.id}
              label={item.label}
              selected={item.id === chosen}
              onPress={() => onChoose(item.id)}
              testID={`publish-place-${item.id}`}
            />
          ))}
        </View>
      )}
    </View>
  );
}
