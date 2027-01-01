import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, View } from 'react-native';

import { PLATFORMS } from '@weloot/shared';

import { CaseStrip, Dot, GameIcon, mediumIcon, Skeleton, Text } from '@/components';
import { facts, useListingLabels } from '@/features/listings/grid/listingLabels';
import type { ListingTileData } from '@/features/listings/grid/ListingTile';
import { SIGN_INSET } from '@/features/listings/grid/density';
import { Terms } from '@/features/listings/grid/Terms';
import { CardPicture, CardPictures } from '@/features/listings/CardPictures';
import { isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

import { ScrollingName } from './ScrollingName';

/** Three and a bit to a phone's width: the cut one says there's more. */
export const COVER_WIDTH = 106;
const COVER_HEIGHT = 142;
/** The Wanted sign's plate (WantButton). */
const WANT_SIZE = 36;
/** Fewer than this look lost in a row of covers: they're listed instead. */
export const MIN_COVERS = 3;

type CardProps = {
  item: ListingTileData;
  onPress: (item: ListingTileData) => void;
  /** The Wanted sign. */
  wantButton: ReactNode;
};

const NoPicture = ({ item, size }: { item: ListingTileData; size: number }) => (
  <View className="flex-1 items-center justify-center">
    <GameIcon name={mediumIcon(item.platform)} size={size} color={colors['text-muted']} />
  </View>
);

/** A small listing for a sideways row: the cover, the name, what it costs, how far and in which city. */
export function CoverCard({ item, onPress, wantButton }: CardProps) {
  const { t } = useTranslation();
  const { all, distance, copies } = useListingLabels(item);
  return (
    <View style={{ width: COVER_WIDTH }}>
      <Pressable
        accessible
        accessibilityRole="button"
        accessibilityLabel={item.isNew ? t('common.isNew', { label: all }) : all}
        onPress={() => onPress(item)}
        className="active:opacity-80"
        testID={`listing-tile-${item.id}`}
      >
        <View
          className="overflow-hidden rounded-[12px] bg-surface-raised"
          style={{ height: COVER_HEIGHT }}
        >
          {/* As in the stash: the console on the case, above the picture and never on it (owner, 2027-01-01). */}
          <CaseStrip label={PLATFORMS[item.platform].label} />
          <View className="flex-1">
            <CardPictures
              item={item}
              width={COVER_WIDTH}
              empty={<NoPicture item={item} size={44} />}
            />
          </View>
        </View>
        {item.isNew ? <Dot className="absolute -end-1 -top-1" testID={`new-${item.id}`} /> : null}
        <View className="pt-1.5">
          <ScrollingName>{item.gameTitle}</ScrollingName>
          <View className="flex-row">
            <Terms item={item} />
          </View>
          {/* The distance before the city: a long city gives way. Several copies may be in several cities. */}
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {facts([
              copies,
              distance,
              copies ? undefined : item.areaName && isolate(item.areaName),
            ])}
          </Text>
        </View>
      </Pressable>
      {/* At the cover's foot: its top is where games put their name. */}
      <View className="absolute end-1.5" style={{ top: COVER_HEIGHT - WANT_SIZE - SIGN_INSET }}>
        {wantButton}
      </View>
    </View>
  );
}

function Line({ item, onPress, wantButton, first }: CardProps & { first: boolean }) {
  const { t } = useTranslation();
  const { all, distance, wantsYours, copies } = useListingLabels(item);
  return (
    <View className={`flex-row items-center gap-3 px-3 ${first ? '' : 'border-t-2 border-border'}`}>
      <Pressable
        accessible
        accessibilityRole="button"
        accessibilityLabel={item.isNew ? t('common.isNew', { label: all }) : all}
        onPress={() => onPress(item)}
        className="flex-1 flex-row items-center gap-3 py-2.5 active:opacity-80"
        testID={`listing-tile-${item.id}`}
      >
        <View className="h-16 w-12 overflow-hidden rounded-[8px] bg-surface-raised">
          {/* Too small to swipe: the first picture stands for the rest. */}
          <CardPicture
            path={item.photoPath}
            coverImageId={item.coverImageId}
            empty={<NoPicture item={item} size={26} />}
          />
        </View>
        {item.isNew ? (
          <Dot className="absolute start-10 top-1.5" testID={`new-${item.id}`} />
        ) : null}
        <View className="flex-1">
          <ScrollingName>{item.gameTitle}</ScrollingName>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {facts([
              PLATFORMS[item.platform].label,
              distance,
              item.areaName && isolate(item.areaName),
            ])}
          </Text>
          {(copies ?? wantsYours) ? (
            <Text variant="caption" tone="accent" numberOfLines={1}>
              {[copies, wantsYours].filter(Boolean).join(' · ')}
            </Text>
          ) : null}
        </View>
        {/* Under the Wanted sign, which stands in the corner. */}
        <View className="min-w-9 flex-row items-center justify-end gap-1.5 self-end">
          <Terms item={item} />
        </View>
      </Pressable>
      <View className="absolute end-1.5 top-1.5">{wantButton}</View>
    </View>
  );
}

function Header({
  title,
  onSeeAll,
  testID,
}: {
  title: string;
  onSeeAll?: (() => void) | undefined;
  testID: string;
}) {
  const { t } = useTranslation();
  return (
    <View className="flex-row items-center justify-between px-4">
      <Text variant="heading">{title}</Text>
      {onSeeAll ? (
        <Pressable
          accessibilityRole="button"
          onPress={onSeeAll}
          hitSlop={12}
          testID={`${testID}-all`}
        >
          <Text variant="subheading" tone="accent">
            {t('home.seeAll')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A part of Home: a title, "See all", and its listings. Hides itself with nothing to show. */
export function Shelf({
  title,
  items,
  layout = 'covers',
  onSeeAll,
  onPressItem,
  renderWantButton,
  onMove,
  onStill,
  testID,
}: {
  title: string;
  /** `null` while loading. */
  items: ListingTileData[] | null;
  /** A row of covers to scroll, or a short list. A row with very few becomes a list. */
  layout?: 'covers' | 'list';
  onSeeAll?: (() => void) | undefined;
  onPressItem: (item: ListingTileData) => void;
  renderWantButton: (item: ListingTileData) => ReactNode;
  /** The row starts and stops moving. */
  onMove?: () => void;
  onStill?: () => void;
  testID: string;
}) {
  if (items && items.length === 0) return null;
  let body;
  if (items === null) {
    body = (
      <View className="flex-row gap-3 overflow-hidden px-4" testID={`${testID}-loading`}>
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[216px] w-[106px] rounded-[12px]" />
        ))}
      </View>
    );
  } else if (layout === 'list' || items.length < MIN_COVERS) {
    body = (
      <View className="mx-4 rounded-card border-[3px] border-border bg-surface">
        {items.map((item, i) => (
          <Line
            key={item.id}
            item={item}
            first={i === 0}
            onPress={onPressItem}
            wantButton={renderWantButton(item)}
          />
        ))}
      </View>
    );
  } else {
    body = (
      <FlatList
        horizontal
        data={items}
        keyExtractor={(item) => item.id}
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-3 px-4 pt-1"
        onScrollBeginDrag={onMove}
        onScrollEndDrag={onStill}
        onMomentumScrollEnd={onStill}
        renderItem={({ item }) => (
          <CoverCard item={item} onPress={onPressItem} wantButton={renderWantButton(item)} />
        )}
      />
    );
  }
  return (
    <View className="gap-2.5" testID={testID}>
      <Header title={title} onSeeAll={items ? onSeeAll : undefined} testID={testID} />
      {body}
    </View>
  );
}
