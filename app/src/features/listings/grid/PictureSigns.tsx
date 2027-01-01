import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { PLATFORMS } from '@weloot/shared';

import { cn, GameIcon, SwapIcon, Text } from '@/components';
import { isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

import { useListingLabels } from './listingLabels';
import type { ListingTileData } from './ListingTile';

/** From the picture's edges to every sign on it: 1.5 in classes. */
export const SIGN_INSET = 6;
/** The Wanted sign's plate (WantButton). */
export const WANT_SIZE = 36;
/** Narrower pictures have no room for a word beside the console. */
const ROOM_FOR_WORDS = 130;

/** One plate for every sign on a picture: the same height, corners and ground. */
function Plate({
  gold = false,
  className,
  testID,
  children,
}: {
  gold?: boolean;
  className?: string;
  testID: string;
  children: ReactNode;
}) {
  return (
    <View
      className={cn(
        'h-7 min-w-7 flex-row items-center justify-center gap-0.5 rounded-[9px]',
        gold ? 'bg-primary' : 'bg-bg/90',
        className,
      )}
      testID={testID}
    >
      {children}
    </View>
  );
}

/**
 * The signs on a card's picture, each in its own corner at every size (owner, 2027-01-01):
 * - top start: what's special, one at a time: a perfect match (only for a real one, or it stops meaning anything), how
 *   many copies, or just listed;
 * - top end: the viewer's console, when this copy is for an older one that plays on it;
 * - bottom start: the owner's photos: the pager's circles, or a camera when there's one picture;
 * - bottom end: the Wanted sign, which the card puts there itself, as it's a button. In a row it's in the row's corner.
 */
export function PictureSigns({ item, width }: { item: ListingTileData; width: number }) {
  const { t } = useTranslation();
  const { perfect, copies } = useListingLabels(item);
  const pictures =
    (item.photoPaths?.length ?? (item.photoPath ? 1 : 0)) + (item.coverImageId ? 1 : 0);
  const roomy = width >= ROOM_FOR_WORDS;
  let special = null;
  if (perfect)
    special = (
      <Plate testID={`perfect-${item.id}`}>
        <SwapIcon size={22} />
      </Plate>
    );
  else if (copies)
    special = (
      <Plate gold className={roomy ? 'px-1.5' : ''} testID={`copies-${item.id}`}>
        <Text variant="caption" className="font-bold text-on-primary">
          {`×${item.copies}`}
        </Text>
      </Plate>
    );
  else if (item.justListed && roomy)
    special = (
      <Plate gold className="px-2" testID={`just-listed-${item.id}`}>
        <Text variant="caption" className="font-bold text-on-primary">
          {t('listings.tile.justListed')}
        </Text>
      </Plate>
    );
  return (
    <>
      <View
        className="absolute inset-x-1.5 top-1.5 flex-row items-start justify-between gap-0.5"
        pointerEvents="none"
      >
        {special ?? <View />}
        {item.worksOn ? (
          <Plate className={cn('shrink', roomy ? 'px-1.5' : 'px-1')} testID={`works-${item.id}`}>
            <Ionicons name="checkmark" size={roomy ? 13 : 10} color={colors.primary} />
            <Text
              variant="caption"
              tone="accent"
              numberOfLines={1}
              className={cn('shrink', roomy ? 'text-[12px]' : 'text-[11px]')}
            >
              {isolate(PLATFORMS[item.worksOn].label.replace(/^Xbox (?=Series)/, ''))}
            </Text>
          </Plate>
        ) : null}
      </View>
      {item.hasPhotos && pictures < 2 ? (
        <View className="absolute bottom-1.5 start-1.5" pointerEvents="none">
          <Plate testID={`photos-${item.id}`}>
            <GameIcon name="photos" size={17} />
          </Plate>
        </View>
      ) : null}
    </>
  );
}
