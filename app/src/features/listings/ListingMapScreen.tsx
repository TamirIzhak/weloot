import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';
import MapView, { Circle, Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorState, GameIcon, Text } from '@/components';
import { startRegion } from '@/features/search/mapPoints';
import { MAP_STYLE } from '@/features/search/mapStyle';
import { colors } from '@/theme/tokens';

import { useListing, type Listing } from './useListing';
import { usePlace } from './usePlace';

/** A listing's point is rounded to about 1 km, so the game is somewhere in this circle. */
const AREA_METERS = 800;

/** Where a game is: its area, never an address, and where the viewer looks from. */
export function ListingMapScreen({ listingId }: { listingId: string }) {
  const { t } = useTranslation();
  const state = useListing(listingId);
  if (state.status === 'loading') {
    return <ActivityIndicator color={colors.primary} className="mt-10" />;
  }
  if (state.status !== 'ready') return <ErrorState title={t('listings.map.failed')} />;
  return <ListingMap listing={state.listing} />;
}

function ListingMap({ listing }: { listing: Listing }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { area, distance, from } = usePlace(listing);
  const { lat, lng } = listing.location;
  const places = [{ _geoloc: { lat, lng } }];
  if (from) places.push({ _geoloc: { lat: from.lat, lng: from.lng } });
  return (
    <View className="flex-1" testID="listing-map">
      <MapView
        style={{ flex: 1 }}
        provider={PROVIDER_GOOGLE}
        initialRegion={startRegion(places, null)}
        customMapStyle={MAP_STYLE}
        userInterfaceStyle="dark"
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        testID="map"
      >
        <Circle
          center={{ latitude: lat, longitude: lng }}
          radius={AREA_METERS}
          strokeWidth={3}
          strokeColor={colors.primary}
          fillColor={`${colors.primary}40`}
        />
        <Marker
          coordinate={{ latitude: lat, longitude: lng }}
          anchor={{ x: 0.5, y: 0.5 }}
          accessibilityLabel={t('listings.map.gameHere', { title: listing.gameTitle })}
          testID="map-game"
        >
          <View className="h-11 w-11 items-center justify-center rounded-full border-2 border-bg bg-primary">
            <GameIcon name="disc" size={24} color={colors['on-primary']} />
          </View>
        </Marker>
        {from ? (
          <Marker
            coordinate={{ latitude: from.lat, longitude: from.lng }}
            anchor={{ x: 0.5, y: 0.5 }}
            accessibilityLabel={t('listings.map.you')}
            testID="map-you"
          >
            <View className="rounded-full border-2 border-bg bg-text-primary px-2.5 py-1">
              <Text variant="caption" style={{ color: colors['on-primary'] }}>
                {t('listings.map.you')}
              </Text>
            </View>
          </Marker>
        ) : null}
      </MapView>
      <View
        className="gap-1 border-t-[3px] border-border bg-surface px-4 pt-3"
        style={{ paddingBottom: Math.max(16, insets.bottom + 8) }}
      >
        <Text variant="heading">{distance ? `${area} · ${distance}` : area}</Text>
        <Text tone="secondary">{t('listings.map.about')}</Text>
      </View>
    </View>
  );
}
