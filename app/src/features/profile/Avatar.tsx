import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { avatarFor, type UserProfile } from '@weloot/shared';

import { cn } from '@/components';
import { photoUrl } from '@/features/listings/photos';

import { CHARACTERS } from './characters';

type Picture = Pick<UserProfile, 'avatar' | 'photoPath' | 'deletedAt'>;

/**
 * Someone's picture (#232): their own photo, or their character; everyone has one from the start. A photo that can't be
 * opened (taken down after a report) shows the character. Always beside the name, so screen readers skip it.
 */
export function Avatar({
  uid,
  profile,
  size,
  className,
}: {
  uid: string;
  /** Leave out while it loads: an empty circle, so the picture doesn't change in front of the user. */
  profile: Picture | undefined;
  size: number;
  className?: string;
}) {
  const url = useProfilePhoto(profile?.photoPath);
  const character = profile?.deletedAt ? 'ghost' : (profile?.avatar ?? avatarFor(uid));
  const source = !profile || url === 'loading' ? null : (url ?? CHARACTERS[character]);
  return (
    <View
      className={cn('overflow-hidden rounded-full bg-surface-raised', className)}
      style={{ width: size, height: size }}
    >
      {source ? (
        <Image
          source={source}
          style={{ width: '100%', height: '100%' }}
          contentFit="cover"
          accessible={false}
        />
      ) : null}
    </View>
  );
}

/** The photo's address; null without one. */
function useProfilePhoto(path: string | undefined): string | 'loading' | null {
  const [found, setFound] = useState<{ path: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    photoUrl(path).then(
      (url) => cancelled || setFound({ path, url }),
      () => cancelled || setFound({ path, url: null }),
    );
    return () => {
      cancelled = true;
    };
  }, [path]);
  if (!path) return null;
  return found?.path === path ? found.url : 'loading';
}
