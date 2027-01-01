import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Circle, Marker } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorState, Text } from '@/components';
import { ChestLoader } from '@/features/wantlist/ChestLoader';
import { GamesMap, type PlacedGame } from '@/features/search/GamesMap';
import { startRegion } from '@/features/search/mapPoints';
import { currentLanguage } from '@/i18n';
import { colors } from '@/theme/tokens';

import { listingToTile } from './tileData';
import { useListing, type Listing } from './useListing';
import { usePlace } from './usePlace';

/** A listing's point is rounded to about 1 km, so the game is somewhere in this circle. */
const AREA_METERS = 800;

/** Where a game is: its area, never an address, and where the viewer looks from. Only this game (owner, 2027-01-01): the others are on search's map. */
export function ListingMapScreen({ listingId }: { listingId: string }) {
  const { t } = useTranslation();
  const state = useListing(listingId);
  if (state.status === 'loading') {
    return (
      <View className="mt-10">
        <ChestLoader label={t('search.map.loading')} />
      </View>
    );
  }
  if (state.status !== 'ready') return <ErrorState title={t('listings.map.failed')} />;
  return <ListingMap listing={state.listing} />;
}

function ListingMap({ listing }: { listing: Listing }) {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const language = currentLanguage();
  const { area, distance, from } = usePlace(listing);
  const { lat, lng } = listing.location;
  const places = [{ _geoloc: { lat, lng } }];
  if (from) places.push({ _geoloc: { lat: from.lat, lng: from.lng } });
  const [start] = useState(() => ({ region: startRegion(places, null), selected: null }));
  const games: PlacedGame[] = [
    { tile: listingToTile(listing, from, language), _geoloc: { lat, lng } },
  ];
  return (
    <View className="flex-1" testID="listing-map">
      <GamesMap
        games={games}
        start={start}
        onPressItem={() => router.back()}
        card={false}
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
