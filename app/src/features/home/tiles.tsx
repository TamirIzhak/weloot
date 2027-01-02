import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, useWindowDimensions, View } from 'react-native';

import {
  CaseStrip,
  cn,
  Dot,
  GameIcon,
  mediumIcon,
  PriceTag,
  Sign,
  SwapIcon,
  Text,
} from '@/components';
import { CardPicture } from '@/features/listings/CardPictures';
import { useListingLabels } from '@/features/listings/grid/listingLabels';
import type { ListingTileData } from '@/features/listings/grid/ListingTile';
import { colors } from '@/theme/tokens';

/** From the edge of the screen, and between pictures. */
/** The page's side space, as `px-4` draws it: a rem is 14 points on a phone and 16 in a browser. */
export const EDGE = Platform.OS === 'web' ? 16 : 14;
const GAP = 10;
const STRIP = 16;

/** A case: a little taller than wide, with the console's strip on top. */
const heightOf = (width: number) => Math.round(width * 1.34) + STRIP;

type Open = (item: ListingTileData) => void;

/** A listed game as its case, with what it goes for at its foot (`foot`) or hanging on it (`tag`). */
function Case({
  item,
  width,
  height,
  big,
  tag,
  onPress,
}: {
  item: ListingTileData;
  width: number;
  height: number;
  big?: boolean;
  tag?: boolean;
  onPress: Open;
}) {
  const { t } = useTranslation();
  const { all, amount, perfect } = useListingLabels(item);
  const size = big ? 24 : 17;
  return (
    <Pressable
      accessible
      accessibilityRole="button"
      accessibilityLabel={item.isNew ? t('common.isNew', { label: all }) : all}
      onPress={() => onPress(item)}
      style={{ width, height }}
      className="active:opacity-80"
      testID={`listing-tile-${item.id}`}
    >
      <View className="flex-1 overflow-hidden rounded-[12px] border-2 border-border bg-surface-raised">
        <CaseStrip platform={item.platform} />
        <View className="flex-1">
          {/* The game's cover, as everywhere a game is chosen; the owner's photos are on its page. */}
          <CardPicture
            path={item.coverImageId ? undefined : item.photoPath}
            coverImageId={item.coverImageId}
            empty={
              <View className="flex-1 items-center justify-center">
                <GameIcon
                  name={mediumIcon(item.platform)}
                  size={big ? 64 : 36}
                  color={colors['text-muted']}
                />
              </View>
            }
          />
        </View>
        {tag ? null : (
          <View
            className={cn(
              'absolute inset-x-0 bottom-0 flex-row items-center justify-center gap-1 bg-bg/90 px-1',
              big ? 'h-9' : 'h-6',
            )}
          >
            {perfect ? (
              <SwapIcon size={size} />
            ) : item.isForTrade ? (
              <GameIcon name="trade" size={size} />
            ) : (
              <Sign name="price" size={size} />
            )}
            {amount ? (
              <Text
                tone="accent"
                numberOfLines={1}
                adjustsFontSizeToFit
                className={cn(
                  'shrink font-display',
                  big ? 'text-[25px] leading-[30px]' : 'text-[17px] leading-[22px]',
                )}
              >
                {amount}
              </Text>
            ) : null}
          </View>
        )}
      </View>
      {tag && amount ? (
        <View className="absolute -start-1 bottom-2.5">
          <PriceTag price={amount} width={Math.min(76, width * 0.7)} />
        </View>
      ) : null}
      {item.isNew ? (
        <Dot onCover className="absolute -start-1 -top-1" testID={`new-${item.id}`} />
      ) : null}
    </Pressable>
  );
}

const useWidth = () => useWindowDimensions().width - EDGE * 2;

/** One big picture and four small; `turned` has the big one last. */
export function Mosaic({
  items,
  turned = false,
  onPress,
}: {
  items: readonly ListingTileData[];
  turned?: boolean;
  onPress: Open;
}) {
  const unit = (useWidth() - GAP * 2) / 4 - 0.01;
  const small = heightOf(unit);
  const [first, ...rest] = items;
  if (!first) return null;
  const big = (
    <Case
      key={first.id}
      item={first}
      width={unit * 2}
      height={small * 2 + GAP}
      big
      onPress={onPress}
    />
  );
  return (
    <View className="flex-row justify-between px-4">
      {turned ? null : big}
      {/* Two columns of two, so that they line up with the big one. */}
      <View className="flex-row flex-wrap" style={{ width: unit * 2 + GAP, gap: GAP }}>
        {rest.map((item) => (
          <Case key={item.id} item={item} width={unit} height={small} onPress={onPress} />
        ))}
      </View>
      {turned ? big : null}
    </View>
  );
}

/** Rows of three. */
export function Wall({
  items,
  tag = false,
  onPress,
}: {
  items: readonly ListingTileData[];
  tag?: boolean;
  onPress: Open;
}) {
  // Not rounded: the row ends where the page does. A hair less, so three always fit.
  const width = (useWidth() - GAP * 2) / 3 - 0.01;
  return (
    <View className="flex-row flex-wrap px-4" style={{ gap: GAP, rowGap: tag ? 12 : GAP }}>
      {items.map((item) => (
        <Case
          key={item.id}
          item={item}
          width={width}
          height={heightOf(width)}
          tag={tag}
          onPress={onPress}
        />
      ))}
    </View>
  );
}

/** A part of Home: on the page's ground, or a band of its own colour. */
export function Part({
  title,
  band,
  onSeeAll,
  onLayout,
  children,
  testID,
}: {
  title: string;
  band?: 'cream' | 'wine';
  onSeeAll?: () => void;
  onLayout?: React.ComponentProps<typeof View>['onLayout'];
  children: ReactNode;
  testID: string;
}) {
  const { t } = useTranslation();
  const ink = band === 'cream' ? 'text-header' : 'text-text-primary';
  return (
    <View
      className={cn(
        'mt-7 gap-3',
        band === 'cream' && 'bg-notice pb-6 pt-5',
        band === 'wine' && 'bg-header pb-6 pt-5',
      )}
      onLayout={onLayout}
      testID={testID}
    >
      <View className="flex-row items-center justify-between px-4">
        <Text variant="heading" className={ink}>
          {title}
        </Text>
        {onSeeAll ? (
          <Pressable
            accessibilityRole="button"
            onPress={onSeeAll}
            hitSlop={12}
            testID={`${testID}-all`}
          >
            <Text variant="subheading" className={band ? ink : 'text-accent'}>
              {t('home.seeAll')}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}
