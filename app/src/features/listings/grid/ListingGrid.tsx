import Ionicons from '@expo/vector-icons/Ionicons';
import {
  useEffect,
  useId,
  useState,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  useWindowDimensions,
  View,
  type FlatList,
  type ListViewToken,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';

import { cn, Text } from '@/components';
import { PullArea } from '@/features/refresh/PullArea';
import type { Pull } from '@/features/refresh/usePull';
import { colors } from '@/theme/tokens';

import { DENSITIES, gridLayout, nextDensity, useGridDensity, type Density } from './density';
import { ListingTile, type ListingTileData } from './ListingTile';

const GAP = 12;
const SIDE_PADDING = 16;
/** The list moves itself when it's pulled down. */
const NO_STRETCH = 'never' as const;
/** The line above `more`: its title and a line of text. */
const LINE_HEIGHT = 76;

type Row = { id: string; items: ListingTileData[]; line?: { title: string; body: string } };

function toRows(
  items: ListingTileData[],
  more: { items: ListingTileData[]; title: string; body: string } | undefined,
  density: Density,
): Row[] {
  const split = (list: ListingTileData[]) =>
    Array.from({ length: Math.ceil(list.length / density) }, (_, i): Row => {
      const row = list.slice(i * density, (i + 1) * density);
      return { id: row[0]?.id ?? String(i), items: row };
    });
  if (!more || more.items.length === 0) return split(items);
  const line: Row = { id: 'more', items: [], line: { title: more.title, body: more.body } };
  return [...split(items), line, ...split(more.items)];
}

const DENSITY_ICONS: Record<Density, ComponentProps<typeof Ionicons>['name']> = {
  1: 'list-outline',
  2: 'grid-outline',
  3: 'apps-outline',
};

/**
 * Remembers the first item of a grid's first visible row. Created once per grid (FlatList doesn't allow a new callback
 * on the fly).
 */
function anchorTracker(gridId: string) {
  return ({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const rows = viewableItems.map(({ item }) => item as Row);
    const first = rows.find((row) => row.items.length > 0)?.items[0]?.id;
    if (first) useGridDensity.getState().setAnchor(gridId, first);
  };
}

/** The 1/2/3 layout toggle shown above each feed (pinch alone isn't discoverable or accessible). */
export function DensityToggle() {
  const { t } = useTranslation();
  const density = useGridDensity((s) => s.density);
  const setDensity = useGridDensity((s) => s.setDensity);
  return (
    <View
      className="flex-row gap-1 self-end rounded-chip bg-surface p-1"
      accessibilityRole="radiogroup"
    >
      {DENSITIES.map((d) => (
        <Pressable
          key={d}
          accessibilityRole="radio"
          accessibilityState={{ checked: density === d }}
          accessibilityLabel={t('listings.grid.perRow', { n: d })}
          onPress={() => setDensity(d)}
          hitSlop={4}
          className={cn('rounded-chip px-2.5 py-1.5', density === d && 'bg-primary')}
          testID={`density-${d}`}
        >
          <Ionicons
            name={DENSITY_ICONS[d]}
            size={18}
            color={density === d ? colors['on-primary'] : colors['text-secondary']}
          />
        </Pressable>
      ))}
    </View>
  );
}

/**
 * Adaptive listing grid (PRD §3.3, #57): 1, 2 or 3 tiles per row (default 2), changed with the toggle or a pinch (one
 * step per gesture). Virtualized by row with fixed row heights, so switching density reopens at the same row. Columns
 * fill start → end, which mirrors in RTL.
 */
export function ListingGrid({
  items,
  onPressItem,
  renderAccessory,
  onScroll,
  onEndReached,
  pull,
  header,
  more,
  ListFooterComponent,
  bottomInset = 0,
  testID = 'listing-grid',
}: {
  items: ListingTileData[];
  onPressItem?: (item: ListingTileData) => void;
  /** A control on each tile (e.g. the Wanted sign). */
  renderAccessory?: (item: ListingTileData) => ReactNode;
  /** E.g. `useHideOnScroll()` (the list is an `Animated.FlatList`). */
  onScroll?: ComponentProps<typeof Animated.FlatList>['onScroll'];
  onEndReached?: () => void;
  /** Pulling it down for other games. `onScroll` has to keep its `scrollY`. */
  pull?: Pull | undefined;
  /** Above the first row, scrolling with it. */
  header?: ReactElement | undefined;
  /** More listings under a line of their own, e.g. ones the search didn't ask for. */
  more?: { items: ListingTileData[]; title: string; body: string } | undefined;
  ListFooterComponent?: ReactElement;
  /** Space after the last row, e.g. to clear the tab bar. */
  bottomInset?: number;
  testID?: string;
}) {
  const { width } = useWindowDimensions();
  const density = useGridDensity((s) => s.density);
  const setDensity = useGridDensity((s) => s.setDensity);
  const gridId = useId();
  const [onViewableItemsChanged] = useState(() => anchorTracker(gridId));
  useEffect(() => () => useGridDensity.getState().forgetAnchor(gridId), [gridId]);
  const layout = gridLayout(width - SIDE_PADDING * 2, density, GAP);
  // Used once per FlatList mount (it remounts on every density change): start at this grid's last first-visible row.
  const rows = toRows(items, more, density);
  const anchor = useGridDensity.getState().anchors[gridId];
  // Fixed for as long as that list is mounted: a list whose start changes jumps there when its contents next grow.
  const [start, setStart] = useState({ density, row: 0 });
  if (start.density !== density) {
    setStart({
      density,
      row: Math.max(
        0,
        rows.findIndex((row) => row.items.some((item) => item.id === anchor)),
      ),
    });
  }
  const startRow = start.row;
  // Rows are placed by their known heights, which start below the header.
  const [headerHeight, setHeaderHeight] = useState(0);
  const above = header ? headerHeight + GAP : 0;
  const lineAt = rows.findIndex((row) => row.line);

  const pinch = Gesture.Pinch()
    .runOnJS(true)
    .onEnd((event) => setDensity(nextDensity(density, event.scale)));

  const grid = (
    <GestureDetector gesture={pull ? Gesture.Simultaneous(pinch, pull.gesture) : pinch}>
      <Animated.FlatList
        {...(pull
          ? {
              ref: pull.list as unknown as Ref<FlatList<Row>>,
              // A new list starts without a scroll event.
              onLayout: () => {
                if (startRow === 0) pull.scrollY.set(0);
              },
              overScrollMode: NO_STRETCH,
              bounces: false,
            }
          : {})}
        // A new list per density: FlatList can't change its column count in place.
        key={`density-${density}`}
        data={rows}
        keyExtractor={(row) => row.id}
        renderItem={({ item: row }) =>
          row.line ? (
            <View
              className="justify-end border-t-[3px] border-border"
              style={{ height: LINE_HEIGHT }}
              testID="grid-more"
            >
              <Text variant="heading" numberOfLines={1}>
                {row.line.title}
              </Text>
              <Text variant="caption" tone="secondary" numberOfLines={1}>
                {row.line.body}
              </Text>
            </View>
          ) : (
            <View className="flex-row" style={{ gap: GAP }}>
              {row.items.map((item) => (
                <ListingTile
                  key={item.id}
                  item={item}
                  density={density}
                  width={layout.tileWidth}
                  onPress={onPressItem}
                  accessory={renderAccessory?.(item)}
                />
              ))}
            </View>
          )
        }
        contentContainerStyle={{
          paddingHorizontal: SIDE_PADDING,
          gap: GAP,
          paddingBottom: bottomInset,
        }}
        getItemLayout={(_, index) => {
          const pastLine = lineAt >= 0 && index > lineAt;
          return {
            length: index === lineAt ? LINE_HEIGHT + GAP : layout.rowHeight,
            offset:
              above +
              layout.rowHeight * (pastLine ? index - 1 : index) +
              (pastLine ? LINE_HEIGHT + GAP : 0),
            index,
          };
        }}
        initialScrollIndex={startRow}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={{ itemVisiblePercentThreshold: 50 }}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onEndReached={onEndReached}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={
          header ? (
            <View onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)}>
              {header}
            </View>
          ) : undefined
        }
        keyboardShouldPersistTaps="handled"
        ListFooterComponent={ListFooterComponent}
        windowSize={7}
        removeClippedSubviews
        testID={testID}
      />
    </GestureDetector>
  );
  return pull ? <PullArea pull={pull}>{grid}</PullArea> : grid;
}
