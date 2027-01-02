import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, View } from 'react-native';

import { ActionSheet, Badge, Button, ErrorState, Text, Skeleton, LoadingForm } from '@/components';
import { colors } from '@/theme/tokens';

import {
  deletePhoto,
  freeSlot,
  MAX_PHOTOS,
  photoPath,
  photoUrl,
  preparePhoto,
  uploadPhoto,
} from './photos';
import { pickPhotos, type PhotoSource } from './pickPhotos';
import { useListing } from './useListing';

type Upload = { fileUri: string; progress: number; failed: boolean; done: boolean };

/**
 * Add or remove a listing's photos (PRD W2 step 4, optional): camera or gallery, up to 6, each resized and
 * re-encoded without EXIF, uploaded with progress and a retry. Listings with photos get the "Real photos" badge.
 */
export function PhotosScreen({ listingId, onDone }: { listingId: string; onDone: () => void }) {
  const { t } = useTranslation();
  const listing = useListing(listingId);
  const [uploads, setUploads] = useState<Record<number, Upload>>({});
  const [removed, setRemoved] = useState<string[]>([]);
  const [error, setError] = useState<string | undefined>();
  const [refused, setRefused] = useState(false);
  const [choosing, setChoosing] = useState(false);

  // A removed photo goes at once; the listing (updated by a function) follows.
  const listed = listing.status === 'ready' ? listing.listing.photoPaths : [];
  const stored = listed.filter((path) => !removed.includes(path));
  // A finished upload stays visible until the listing (updated by a function) lists its path.
  const pendingAt = (slot: number) => {
    const entry = uploads[slot];
    return entry && !(entry.done && stored.includes(photoPath(listingId, slot)))
      ? entry
      : undefined;
  };

  if (listing.status === 'loading') return <LoadingForm />;
  if (listing.status !== 'ready') return <ErrorState title={t('listings.photos.loadFailed')} />;

  const usedPaths = [
    ...new Set([
      // Its slot isn't free before the listing let go of it.
      ...listed,
      ...Object.keys(uploads).map((slot) => photoPath(listingId, Number(slot))),
    ]),
  ];
  const remaining = MAX_PHOTOS - usedPaths.length;
  const entries = Object.values(uploads);
  const uploading = entries.some((u) => !u.done && !u.failed);
  const failed = entries.some((u) => u.failed);

  const upload = async (slot: number, fileUri: string) => {
    setRemoved((r) => r.filter((path) => path !== photoPath(listingId, slot)));
    setUploads((u) => ({ ...u, [slot]: { fileUri, progress: 0, failed: false, done: false } }));
    try {
      await uploadPhoto(listingId, slot, fileUri, (progress) =>
        setUploads((u) => (u[slot] ? { ...u, [slot]: { ...u[slot], progress } } : u)),
      );
      setUploads((u) => ({ ...u, [slot]: { fileUri, progress: 1, failed: false, done: true } }));
    } catch {
      setUploads((u) => ({ ...u, [slot]: { fileUri, progress: 0, failed: true, done: false } }));
    }
  };

  const add = async (source: PhotoSource) => {
    setError(undefined);
    setRefused(false);
    const assets = await pickPhotos(source, remaining);
    if (!assets) {
      setError(t('listings.photos.permissionDenied'));
      setRefused(true);
      return;
    }
    const taken = [...usedPaths];
    for (const asset of assets) {
      const slot = freeSlot(taken);
      if (slot === null) break;
      taken.push(photoPath(listingId, slot));
      try {
        const fileUri = await preparePhoto(asset.uri, asset.width, asset.height);
        void upload(slot, fileUri);
      } catch {
        setError(t('listings.photos.prepareFailed'));
      }
    }
  };

  const discard = (slot: number) =>
    setUploads((u) => {
      const next = { ...u };
      delete next[slot];
      return next;
    });

  const remove = async (slot: number, path: string) => {
    setError(undefined);
    setRefused(false);
    discard(slot);
    setRemoved((r) => [...r, path]);
    try {
      await deletePhoto(path);
    } catch {
      setRemoved((r) => r.filter((p) => p !== path));
      setError(t('listings.photos.deleteFailed'));
    }
  };

  return (
    <View className="gap-5" testID="photos-screen">
      <View className="gap-2">
        <Text variant="title">{t('listings.photos.title')}</Text>
        <Text tone="secondary">{t('listings.photos.body')}</Text>
        {stored.length > 0 ? <Badge tone="accent" label={t('listings.photos.badge')} /> : null}
      </View>

      <View className="flex-row flex-wrap justify-between gap-y-3">
        {Array.from({ length: MAX_PHOTOS }, (_, slot) => {
          const path = photoPath(listingId, slot);
          const pending = pendingAt(slot);
          if (pending) {
            return (
              <View
                key={slot}
                className="aspect-square w-[31%] overflow-hidden rounded-card bg-surface"
                testID={`photo-uploading-${slot}`}
              >
                <Image
                  source={pending.fileUri}
                  style={{ width: '100%', height: '100%' }}
                  contentFit="cover"
                />
                <View className="absolute inset-x-0 bottom-0 h-1.5 bg-surface-raised">
                  <View
                    className="h-full bg-primary"
                    style={{ width: `${Math.round(pending.progress * 100)}%` }}
                  />
                </View>
                {pending.failed ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('listings.photos.retry')}
                    onPress={() => void upload(slot, pending.fileUri)}
                    className="absolute inset-0 items-center justify-center bg-bg/70"
                    testID={`photo-retry-${slot}`}
                  >
                    <Ionicons name="refresh" size={28} color={colors.danger} />
                  </Pressable>
                ) : null}
                {pending.failed ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('listings.photos.remove')}
                    onPress={() => discard(slot)}
                    hitSlop={8}
                    className="absolute end-1 top-1 rounded-full bg-bg/80 p-1"
                    testID={`photo-discard-${slot}`}
                  >
                    <Ionicons name="close" size={16} color={colors['text-primary']} />
                  </Pressable>
                ) : null}
              </View>
            );
          }
          if (stored.includes(path)) {
            return (
              <View
                key={slot}
                className="aspect-square w-[31%] overflow-hidden rounded-card bg-surface"
                testID={`photo-${slot}`}
              >
                <RemotePhoto path={path} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('listings.photos.remove')}
                  onPress={() => void remove(slot, path)}
                  hitSlop={8}
                  className="absolute end-1 top-1 rounded-full bg-bg/80 p-1"
                  testID={`photo-remove-${slot}`}
                >
                  <Ionicons name="close" size={16} color={colors['text-primary']} />
                </Pressable>
              </View>
            );
          }
          return (
            <Pressable
              key={slot}
              accessibilityRole="button"
              accessibilityLabel={t('listings.photos.add')}
              disabled={remaining <= 0}
              onPress={() => setChoosing(true)}
              className="aspect-square w-[31%] items-center justify-center rounded-card border border-dashed border-border active:bg-surface"
              testID={`photo-add-${slot}`}
            >
              <Ionicons name="add" size={32} color={colors.primary} />
            </Pressable>
          );
        })}
      </View>

      {error ? (
        <Text tone="danger" accessibilityLiveRegion="polite" testID="photos-error">
          {error}
        </Text>
      ) : failed ? (
        <Text tone="danger" accessibilityLiveRegion="polite" testID="photos-upload-failed">
          {t('listings.photos.uploadFailed')}
        </Text>
      ) : uploading ? (
        <Text tone="secondary" accessibilityLiveRegion="polite" testID="photos-uploading">
          {t('listings.photos.uploading')}
        </Text>
      ) : null}

      {refused ? (
        <Button
          variant="secondary"
          className="self-center"
          label={t('listings.identify.camera.openSettings')}
          onPress={() => void Linking.openSettings()}
          testID="photos-settings"
        />
      ) : null}

      <View className="gap-3">
        <View className="flex-row gap-3">
          <Button
            variant="secondary"
            className="flex-1"
            label={t('listings.photos.cameraShort')}
            icon={<Ionicons name="camera-outline" size={20} color={colors['text-primary']} />}
            disabled={remaining <= 0}
            onPress={() => void add('camera')}
            testID="photos-camera"
          />
          <Button
            variant="secondary"
            className="flex-1"
            label={t('listings.photos.libraryShort')}
            icon={<Ionicons name="images-outline" size={20} color={colors['text-primary']} />}
            disabled={remaining <= 0}
            onPress={() => void add('library')}
            testID="photos-library"
          />
        </View>
        <Button
          size="lg"
          fullWidth
          label={t('listings.photos.done')}
          // Leaving mid-upload would hide whether it worked.
          loading={uploading}
          onPress={onDone}
          testID="photos-done"
        />
      </View>
      <ActionSheet
        sheet={
          choosing
            ? {
                title: t('listings.photos.add'),
                actions: [
                  {
                    label: t('listings.photos.camera'),
                    icon: 'camera-outline',
                    onPress: () => void add('camera'),
                    testID: 'photo-add-camera',
                  },
                  {
                    label: t('listings.photos.library'),
                    icon: 'images-outline',
                    onPress: () => void add('library'),
                    testID: 'photo-add-library',
                  },
                ],
              }
            : null
        }
        onClose={() => setChoosing(false)}
      />
    </View>
  );
}

function RemotePhoto({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    photoUrl(path).then(
      (u) => !cancelled && setUrl(u),
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [path]);
  return url ? (
    <Image source={url} style={{ width: '100%', height: '100%' }} contentFit="cover" />
  ) : (
    <Skeleton className="flex-1" />
  );
}
