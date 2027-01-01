import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useWindowDimensions, View } from 'react-native';
import MapView, { PROVIDER_GOOGLE } from 'react-native-maps';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { ListingTile, type ListingTileData } from '@/features/listings/grid/ListingTile';
import { ChestLoader } from '@/features/wantlist/ChestLoader';
import { useWantButton } from '@/features/wantlist/useWantButton';

import { CoverMarker } from './CoverMarker';
import { inView, placeGames, type MapRegion } from './mapPoints';
import { MAP_STYLE } from './mapStyle';

const GUTTER = 16;
const LOADER_MAX_MS = 8000;
/** The most markers at once: more would hold the phone up. */
const MARKERS_MAX = 150;

export type PlacedGame = { tile: ListingTileData; _geoloc: { lat: number; lng: number } };
/** Where the map was and which game was tapped, to find it the same way again. */
export type MapMemory = { region: MapRegion; selected: string | null };

/**
 * Every game at its area, as its cover or a dot. Tapping one shows its card over the map, and tapping the card opens
 * its page; the map stays as it was, with the card, for the way back (owner, 2027-01-01).
 */
export function GamesMap({
  games,
  start,
  onMove,
  onPressItem,
  card = true,
  bottomInset = 0,
  children,
  testID,
}: {
  games: readonly PlacedGame[];
  start: MapMemory;
  onMove?: (memory: MapMemory) => void;
  onPressItem: (item: ListingTileData) => void;
  /** Off where the game is already known: a tap goes straight to it. */
  card?: boolean;
  bottomInset?: number;
  /** More to draw on the map. */
  children?: ReactNode;
  testID: string;
}) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const wantButton = useWantButton();
  const [memory, setMemory] = useState(start);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // Without a connection the map may never say it's drawn.
    const timer = setTimeout(() => setReady(true), LOADER_MAX_MS);
    return () => clearTimeout(timer);
  }, []);
  const pins = useMemo(
    () => placeGames(games, memory.region.longitudeDelta),
    [games, memory.region.longitudeDelta],
  );
  const open = card ? games.find(({ tile }) => tile.id === memory.selected)?.tile : undefined;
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
        {pins
          .filter((pin) => inView(pin, memory.region))
          .slice(0, MARKERS_MAX)
          .map(({ lat, lng, kind, item: { tile } }) => {
            const selected = card && tile.id === memory.selected;
            const dot = kind === 'dot' && !selected;
            return (
              <CoverMarker
                // A new look needs a new marker: Android draws each one once.
                key={`${tile.id}_${dot}_${selected}`}
                lat={lat}
                lng={lng}
                cover={tile.coverImageId ?? null}
                dot={dot}
                selected={selected}
                label={tile.gameTitle}
                onPress={() => (card ? move({ selected: tile.id }) : onPressItem(tile))}
                testID={`map-game-${tile.id}`}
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
      {open ? (
        <Animated.View
          key={open.id}
          entering={FadeInDown.duration(180)}
          className="absolute inset-x-0 items-center"
          style={{ bottom: bottomInset + GUTTER }}
          pointerEvents="box-none"
          testID="map-card"
        >
          <ListingTile
            item={open}
            density={1}
            width={width - GUTTER * 2}
            onPress={onPressItem}
            accessory={wantButton(open)}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}
