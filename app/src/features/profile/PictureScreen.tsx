import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Image } from 'expo-image';

import { AVATARS, avatarFor, type AvatarKey, type UserProfile } from '@weloot/shared';

import { cn, IconButton, Text, useToast } from '@/components';
import { feel } from '@/features/feel/feel';
import type { PhotoSource } from '@/features/listings/pickPhotos';
import { colors } from '@/theme/tokens';

import { Avatar } from './Avatar';
import { CHARACTERS } from './characters';
import { chooseCharacter, pickProfilePhoto, savePhoto } from './pictureApi';

/** The user's picture (#232): a tap on a character is enough, or their own photo, cropped. */
export function PictureScreen({ uid, profile }: { uid: string; profile: UserProfile }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const current = profile.photoPath ? null : (profile.avatar ?? avatarFor(uid));

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch {
      toast.show(t('profile.picture.failed'), 'error');
    } finally {
      setBusy(false);
    }
  };
  const choose = (key: AvatarKey) => {
    if (key === current) return;
    feel('tick');
    void run(() => chooseCharacter(uid, key, profile.photoPath));
  };
  const photo = (source: PhotoSource) =>
    run(async () => {
      const uri = await pickProfilePhoto(source);
      if (uri === null) toast.show(t('listings.photos.permissionDenied'), 'error');
      if (uri) await savePhoto(uid, uri, profile.photoPath);
    });

  return (
    <View className="gap-5" testID="picture-screen">
      <View className="items-center">
        <View className="rounded-full border-[3px] border-primary">
          <Avatar uid={uid} profile={profile} size={120} />
          {busy ? (
            <View className="absolute inset-0 items-center justify-center">
              <ActivityIndicator size="large" color={colors.primary} testID="picture-busy" />
            </View>
          ) : null}
        </View>
      </View>
      <View className="flex-row gap-3">
        <View className="flex-1">
          <IconButton
            sign="camera"
            label={t('profile.picture.camera')}
            disabled={busy}
            onPress={() => void photo('camera')}
            testID="picture-camera"
          />
        </View>
        <View className="flex-1">
          <IconButton
            sign="gallery"
            label={t('profile.picture.gallery')}
            disabled={busy}
            onPress={() => void photo('library')}
            testID="picture-library"
          />
        </View>
      </View>
      <Text variant="caption" tone="muted" className="text-center">
        {t('profile.picture.public')}
      </Text>
      <View className="flex-row flex-wrap justify-between gap-y-4" accessibilityRole="radiogroup">
        {AVATARS.map((key) => (
          <Pressable
            key={key}
            accessibilityRole="radio"
            accessibilityLabel={t(`profile.picture.characters.${key}`)}
            accessibilityState={{ selected: key === current }}
            disabled={busy}
            onPress={() => choose(key)}
            className={cn(
              'h-[78px] w-[78px] overflow-hidden rounded-full border-[3px] active:opacity-80',
              key === current ? 'border-primary' : 'border-border',
            )}
            testID={`character-${key}`}
          >
            <Image source={CHARACTERS[key]} style={{ width: '100%', height: '100%' }} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}
