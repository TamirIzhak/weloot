import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';
import { Circle, Marker } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorState, Text } from '@/components';
import { GamesMap, type PlacedGame } from '@/features/search/GamesMap';
import { startRegion } from '@/features/search/mapPoints';
import { toTile } from '@/features/search/searchFilters';
import { useListingSearch } from '@/features/search/useListingSearch';
import { useViewer } from '@/features/search/useViewer';
import { currentLanguage } from '@/i18n';
import { colors } from '@/theme/tokens';

import { listingToTile } from './tileData';
import { useListing, type Listing } from './useListing';
import { usePlace } from './usePlace';

/** A listing's point is rounded to about 1 km, so the game is somewhere in this circle. */
const AREA_METERS = 800;
/** Other games shown around it. */
const NEARBY_KM = 15;
const NEARBY_MAX = 100;

/** Where a game is: its area, never an address, where the viewer looks from, and what else is around. */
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
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const language = currentLanguage();
  const viewer = useViewer();
  const { area, distance, from } = usePlace(listing);
  const { lat, lng } = listing.location;
  const places = [{ _geoloc: { lat, lng } }];
  if (from) places.push({ _geoloc: { lat: from.lat, lng: from.lng } });
  const [start] = useState(() => ({ region: startRegion(places, null), selected: null }));
  const nearby = useListingSearch(
    viewer.pending
      ? null
      : {
          query: '',
          filters: { excludeUserIds: [...viewer.excludedUserIds].sort() },
          area: { lat, lng, radiusKm: NEARBY_KM },
          perPage: NEARBY_MAX,
        },
    0,
  );
  const games: PlacedGame[] = [
    // First, so its cover is the one shown for its place.
    { tile: listingToTile(listing, from, language), _geoloc: { lat, lng } },
    ...(nearby.status === 'ready' ? nearby.hits : [])
      .filter((hit) => hit.objectID !== listing.id)
      .map((hit) => ({ tile: toTile(hit, from, language), _geoloc: hit._geoloc })),
  ];
  return (
    <View className="flex-1" testID="listing-map">
      <GamesMap
        games={games}
        start={start}
        onPressItem={(item) =>
          item.id === listing.id
            ? router.back()
            : router.push({ pathname: '/listings/[id]', params: { id: item.id } })
        }
        testID="listing-games-map"
      >
        <Circle
          center={{ latitude: lat, longitude: lng }}
          radius={AREA_METERS}
          strokeWidth={3}
          strokeColor={colors.primary}
          fillColor={`${colors.primary}40`}
        />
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
      </GamesMap>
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
