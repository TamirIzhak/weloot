import { Image } from 'expo-image';
import type { ReactNode } from 'react';

import { coverUrl } from '@/features/catalog/igdbImages';

import { PhotoPager } from './PhotoPager';
import { useThumbUrl } from './usePhotoUrls';

type Pictured = { id: string; coverImageId?: string; photoPath?: string; photoPaths?: string[] };

/** The owner's photos, and the game's cover last (owner, 2026-12-31): real ones first, then what the game is. */
export function CardPictures({
  item,
  width,
  dots,
  empty,
}: {
  item: Pictured;
  width: number;
  dots?: 'start' | 'center' | 'end';
  /** Shown for a game with neither a photo nor a cover. */
  empty: ReactNode;
}) {
  const photos = item.photoPaths ?? (item.photoPath ? [item.photoPath] : []);
  return (
    <PhotoPager
      // A card is reused for another listing while scrolling: start at its first picture.
      key={item.id}
      count={photos.length + (item.coverImageId ? 1 : 0)}
      width={width}
      {...(dots ? { dots } : {})}
      renderPicture={(i) => (
        <CardPicture path={photos[i]} coverImageId={item.coverImageId} empty={empty} />
      )}
    />
  );
}

/** One picture for a card: a photo's small copy, or the cover. */
export function CardPicture({
  path,
  coverImageId,
  empty,
}: {
  path: string | undefined;
  coverImageId: string | undefined;
  empty: ReactNode;
}) {
  const photo = useThumbUrl(path);
  const image = photo ?? (coverImageId ? coverUrl(coverImageId, 'cover_big') : undefined);
  return image ? (
    <Image source={image} style={{ width: '100%', height: '100%' }} contentFit="cover" />
  ) : (
    empty
  );
}
