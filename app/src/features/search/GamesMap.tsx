import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import MapView, { PROVIDER_GOOGLE } from 'react-native-maps';

import { ListingTile, type ListingTileData } from '@/features/listings/grid/ListingTile';
import { ChestLoader } from '@/features/wantlist/ChestLoader';
import { useWantButton } from '@/features/wantlist/useWantButton';

import { CoverMarker, FAN_MAX } from './CoverMarker';
import { cellSize, groupByPlace, inView, type MapRegion } from './mapPoints';
import { MAP_STYLE } from './mapStyle';

const TILE_WIDTH = 150;
const LOADER_MAX_MS = 8000;
/** The most games listed below the map for one place. */
const PLACE_MAX = 30;

export type PlacedGame = { tile: ListingTileData; _geoloc: { lat: number; lng: number } };
/** Where the map was and which place was tapped, to find it the same way again. */
export type MapMemory = { region: MapRegion; selected: string | null };

/**
 * Games by place, as their covers. Listings are placed at their area (~1 km), so one marker can hold several: it fans
 * out their covers, and tapping it lists them below. A game on its own opens at once, and stays marked for the way back.
 */
export function GamesMap({
  games,
  start,
  onMove,
  onPressItem,
  bottomInset = 0,
  children,
  testID,
}: {
  games: readonly PlacedGame[];
  start: MapMemory;
  onMove?: (memory: MapMemory) => void;
  onPressItem: (item: ListingTileData) => void;
  bottomInset?: number;
  /** More to draw on the map. */
  children?: ReactNode;
  testID: string;
}) {
  const { t } = useTranslation();
  const wantButton = useWantButton();
  const [memory, setMemory] = useState(start);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // Without a connection the map may never say it's drawn.
    const timer = setTimeout(() => setReady(true), LOADER_MAX_MS);
    return () => clearTimeout(timer);
  }, []);
  const cell = cellSize(memory.region.longitudeDelta);
  const points = useMemo(() => groupByPlace(games, cell), [games, cell]);
  const open = points.find((point) => point.id === memory.selected);
  const move = (change: Partial<MapMemory>) => {
    const next = { ...memory, ...change };
    setMemory(next);
    onMove?.(next);
  };

  return (
    <View className="flex-1 overflow-hidden" testID={testID}>
      <MapView
        style={{ flex: 1 }}
        provider={PROVIDER_GOOGLE}
        initialRegion={start.region}
        customMapStyle={MAP_STYLE}
        userInterfaceStyle="dark"
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        // It stays where the user left it, also behind the game's page.
        moveOnMarkerPress={false}
        // Google's logo has to stay visible above the tab bar.
        mapPadding={{ top: 0, left: 0, right: 0, bottom: bottomInset }}
        onRegionChangeComplete={(region) => move({ region })}
        onMapLoaded={() => setReady(true)}
        onPress={() => move({ selected: null })}
        testID="map"
      >
        {children}
        {/* Only what's in view: hundreds of covers at once would hold the phone up. */}
        {points
          .filter((point) => inView(point, memory.region))
          .map((point) => {
            const first = point.items[0]?.tile;
            if (!first) return null;
            const selected = point.id === memory.selected;
            const count = point.items.length;
            // Different games first: a fan of one cover says nothing.
            const covers = [...new Set(point.items.map(({ tile }) => tile.coverImageId ?? null))];
            return (
              <CoverMarker
                // A new look needs a new marker: Android draws each one once.
                key={`${point.id}_${covers.slice(0, FAN_MAX).join('_')}_${selected}`}
                lat={point.lat}
                lng={point.lng}
                covers={covers}
                selected={selected}
                label={count > 1 ? t('search.map.point', { count }) : first.gameTitle}
                onPress={() => {
                  move({ selected: point.id });
                  if (count === 1) onPressItem(first);
                }}
                testID={`map-point-${point.id}`}
              />
            );
          })}
      </MapView>
      {ready ? null : (
        <View
          className="absolute inset-0 items-center justify-center bg-bg"
          style={{ paddingBottom: bottomInset }}
          pointerEvents="none"
        >
          <ChestLoader label={t('search.map.loading')} testID="map-loading" />
        </View>
      )}
      {open && open.items.length > 1 ? (
        <View
          className="absolute inset-x-0 border-t border-border bg-bg pt-3"
          style={{ bottom: 0, paddingBottom: bottomInset }}
          testID="map-selection"
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-3 px-4 pb-3"
          >
            {open.items.slice(0, PLACE_MAX).map(({ tile }) => (
              <ListingTile
                key={tile.id}
                item={tile}
                density={2}
                width={TILE_WIDTH}
                onPress={onPressItem}
                accessory={wantButton(tile)}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}
