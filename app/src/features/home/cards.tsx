import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, I18nManager, Pressable, View } from 'react-native';

import { PLATFORMS } from '@weloot/shared';

import { Dot, GameIcon, mediumIcon, Skeleton, Text } from '@/components';
import { coverUrl } from '@/features/catalog/igdbImages';
import { useListingLabels } from '@/features/listings/grid/listingLabels';
import type { ListingTileData } from '@/features/listings/grid/ListingTile';
import { CardPicture, CardPictures } from '@/features/listings/CardPictures';
import { PerfectSign } from '@/features/matches/PerfectSign';
import { isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

import { ScrollingName } from './ScrollingName';

/** Three and a bit to a phone's width: the cut one says there's more. */
export const COVER_WIDTH = 106;
const COVER_HEIGHT = 142;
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

function Price({ item }: { item: ListingTileData }) {
  const { t } = useTranslation();
  const { amount } = useListingLabels(item);
  return (
    <View className="shrink-0 flex-row items-center gap-1">
      <Text variant="subheading" tone="accent" numberOfLines={1} className="text-[21px]">
        {amount ?? t('listings.form.forTrade')}
      </Text>
      {item.isForTrade && amount ? <GameIcon name="trade" size={15} /> : null}
    </View>
  );
}

/** A small listing for a sideways row: the cover, the name, what it costs, how far and in which city. */
export function CoverCard({ item, onPress, wantButton }: CardProps) {
  const { t } = useTranslation();
  const { all, distance, worksOn, copies, perfect } = useListingLabels(item);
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
          <CardPictures
            item={item}
            width={COVER_WIDTH}
            // The Wanted sign is on the other side.
            dots="end"
            empty={<NoPicture item={item} size={44} />}
          />
          <View className="absolute start-1.5 top-1.5 items-start gap-1" pointerEvents="none">
            {perfect ? <PerfectSign id={item.id} /> : null}
            {copies ? (
              <View
                className="h-7 min-w-7 items-center justify-center rounded-[9px] bg-primary px-1.5"
                testID={`copies-${item.id}`}
              >
                <Text variant="caption" className="font-bold text-on-primary">
                  {`×${item.copies}`}
                </Text>
              </View>
            ) : item.hasPhotos ? (
              <View className="h-7 w-7 items-center justify-center rounded-[9px] bg-bg">
                <GameIcon name="photos" size={17} />
              </View>
            ) : null}
          </View>
          {worksOn ? (
            <View className="absolute end-1 top-1.5 rounded-[7px] bg-bg/90 px-1 py-0.5">
              <Text variant="caption" tone="accent" numberOfLines={1} className="text-[11px]">
                {worksOn}
              </Text>
            </View>
          ) : null}
        </View>
        {item.isNew ? <Dot className="absolute -end-1 -top-1" testID={`new-${item.id}`} /> : null}
        <View className="pt-1.5">
          <ScrollingName>{item.gameTitle}</ScrollingName>
          <View className="flex-row items-center justify-between gap-1">
            <Price item={item} />
            {distance ? (
              <Text variant="caption" tone="secondary" numberOfLines={1} className="shrink">
                {distance}
              </Text>
            ) : null}
          </View>
          {item.areaName ? (
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {item.areaName}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {/* At the cover's foot: its top is where games put their name. */}
      <View className="absolute start-1.5" style={{ top: COVER_HEIGHT - 42 }}>
        {wantButton}
      </View>
    </View>
  );
}

/**
 * One line of facts in the app's direction. In Hebrew each starts with a right-to-left mark: after a console's
 * English name, Android would otherwise read the distance's number as English too.
 */
const facts = (parts: readonly (string | undefined)[]) =>
  parts
    .filter(Boolean)
    .map((part) => `${I18nManager.isRTL ? '\u200F' : ''}${part}`)
    .join(' · ');

function Line({ item, onPress, wantButton, first }: CardProps & { first: boolean }) {
  const { t } = useTranslation();
  const { all, distance, wantsYours, worksOn, copies, perfect } = useListingLabels(item);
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
              item.areaName && isolate(item.areaName),
              distance,
            ])}
          </Text>
          {(copies ?? wantsYours ?? worksOn) ? (
            <Text variant="caption" tone="accent" numberOfLines={1}>
              {[copies, worksOn, wantsYours].filter(Boolean).join(' · ')}
            </Text>
          ) : null}
        </View>
        {/* Under the Wanted sign, which stands in the corner. */}
        <View className="min-w-9 flex-row items-center justify-end gap-1.5 self-end">
          {perfect ? <GameIcon name="swap" size={20} /> : null}
          <Price item={item} />
        </View>
      </Pressable>
      <View className="absolute end-2 top-2">{wantButton}</View>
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

/** A gold line at the top of Home for what waits for the user. */
export function GoldLine({
  title,
  body,
  coverImageId,
  action,
  onPress,
  testID,
}: {
  title: string;
  body: string;
  coverImageId: string | undefined;
  action: string;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="mx-4 flex-row items-center gap-3 rounded-card bg-primary px-3 py-2.5 active:bg-primary-pressed"
      testID={testID}
    >
      <View className="h-12 w-9 items-center justify-center overflow-hidden rounded-[7px] bg-on-primary/15">
        {coverImageId ? (
          <Image
            source={coverUrl(coverImageId, 'cover_small')}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
          />
        ) : (
          <Ionicons name="chatbubble-outline" size={20} color={colors['on-primary']} />
        )}
      </View>
      <View className="flex-1">
        <Text className="font-bold text-on-primary" numberOfLines={2}>
          {title}
        </Text>
        <Text variant="caption" className="text-on-primary" numberOfLines={1}>
          {body}
        </Text>
      </View>
      <Text variant="subheading" className="text-on-primary">
        {action}
      </Text>
    </Pressable>
  );
}
