import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';

import type { ListingRecord } from '@weloot/shared';

import { Text } from '@/components';
import { ListingTile, type ListingTileData } from '@/features/listings/grid/ListingTile';
import { currentLanguage, formatNumber } from '@/i18n';
import { colors } from '@/theme/tokens';

import { cellSize, groupByPlace, startRegion } from './mapPoints';
import { MAP_STYLE } from './mapStyle';
import { toTile } from './searchFilters';
import type { SearchArea } from './useListingSearch';

const TILE_WIDTH = 150;

/**
 * Search results by place. Listings are placed at their area (~1 km), so one marker can hold several: it shows how
 * many, and tapping it lists them below.
 */
export function ResultsMap({
  hits,
  area,
  onPressItem,
  renderAccessory,
  bottomInset,
}: {
  hits: ListingRecord[];
  area: SearchArea | null;
  onPressItem: (item: ListingTileData) => void;
  renderAccessory: (item: ListingTileData) => ReactNode;
  bottomInset: number;
}) {
  const { t } = useTranslation();
  const language = currentLanguage();
  const [start] = useState(() => startRegion(hits, area));
  const [cell, setCell] = useState(() => cellSize(start.longitudeDelta));
  const [selected, setSelected] = useState<string | null>(null);
  const points = useMemo(() => groupByPlace(hits, cell), [hits, cell]);
  const open = points.find((point) => point.id === selected);

  return (
    <View className="flex-1 overflow-hidden" testID="results-map">
      <MapView
        style={{ flex: 1 }}
        provider={PROVIDER_GOOGLE}
        initialRegion={start}
        customMapStyle={MAP_STYLE}
        userInterfaceStyle="dark"
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        // Google's logo has to stay visible above the tab bar.
        mapPadding={{ top: 0, left: 0, right: 0, bottom: bottomInset }}
        onRegionChangeComplete={(region) => setCell(cellSize(region.longitudeDelta))}
        onPress={() => setSelected(null)}
        testID="map"
      >
        {points.map((point) => (
          <Marker
            // A new look needs a new marker: Android draws each one once.
            key={`${point.id}_${point.items.length}_${point.id === selected}`}
            coordinate={{ latitude: point.lat, longitude: point.lng }}
            anchor={{ x: 0.5, y: 0.5 }}
            onPress={(event) => {
              event.stopPropagation();
              setSelected(point.id);
            }}
            accessibilityLabel={t('search.map.point', { count: point.items.length })}
            testID={`map-point-${point.id}`}
          >
            <View
              className={
                point.id === selected
                  ? 'h-11 min-w-11 items-center justify-center rounded-full border-2 border-primary bg-bg px-2'
                  : 'h-11 min-w-11 items-center justify-center rounded-full border-2 border-bg bg-primary px-2'
              }
            >
              <Text
                variant="subheading"
                style={{
                  color: point.id === selected ? colors.primary : colors['on-primary'],
                }}
              >
                {formatNumber(point.items.length, language)}
              </Text>
            </View>
          </Marker>
        ))}
      </MapView>
      {open ? (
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
            {open.items.slice(0, 30).map((hit) => {
              const tile = toTile(hit, area, language);
              return (
                <ListingTile
                  key={tile.id}
                  item={tile}
                  density={2}
                  width={TILE_WIDTH}
                  onPress={onPressItem}
                  accessory={renderAccessory(tile)}
                />
              );
            })}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}
