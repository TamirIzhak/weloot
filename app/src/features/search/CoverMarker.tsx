import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { Marker } from 'react-native-maps';

import { coverUrl } from '@/features/catalog/igdbImages';
import { colors } from '@/theme/tokens';

/** After a picture arrives, it still has to be drawn before the marker is copied to the map. */
const DRAWN_MS = 300;
/** Covers shown for one place. */
export const FAN_MAX = 3;
const WIDTH = 47;
const HEIGHT = 62;
/** How far each cover behind sticks out from the one before it. */
const STEP = 17;

/**
 * The covers of the games at a place on the map: one, or a fan of up to three with the first in front. The map shows
 * a marker as a still picture, so it's followed only for a moment after each cover arrives, however late: following
 * every marker all the time slows the map down. Until then each has a disc.
 */
export function CoverMarker({
  lat,
  lng,
  covers,
  selected,
  label,
  onPress,
  testID,
}: {
  lat: number;
  lng: number;
  /** `null`: a game without a cover. */
  covers: readonly (string | null)[];
  selected: boolean;
  label: string;
  onPress: () => void;
  testID: string;
}) {
  const fan = covers.slice(0, FAN_MAX);
  const [loaded, setLoaded] = useState(0);
  /** How many covers the picture on the map has; none was drawn yet at -1. */
  const [drawn, setDrawn] = useState(-1);
  useEffect(() => {
    const timer = setTimeout(() => setDrawn(loaded), DRAWN_MS);
    return () => clearTimeout(timer);
  }, [loaded]);
  const done = () => setLoaded((count) => count + 1);

  return (
    <Marker
      coordinate={{ latitude: lat, longitude: lng }}
      anchor={{ x: 0.5, y: 0.5 }}
      zIndex={selected ? 2 : 1}
      tracksViewChanges={drawn !== loaded}
      onPress={(event) => {
        event.stopPropagation();
        onPress();
      }}
      accessibilityLabel={label}
      testID={testID}
    >
      <View
        style={{ width: WIDTH + STEP * (fan.length - 1), height: HEIGHT + 5 * (fan.length - 1) }}
      >
        {fan
          .map((cover, i) => (
            <View
              key={i}
              className={`absolute overflow-hidden rounded-[9px] border-[3px] bg-surface ${
                selected ? 'border-text-primary' : 'border-primary'
              }`}
              style={{ left: STEP * i, top: 5 * i, width: WIDTH, height: HEIGHT }}
            >
              <View className="absolute inset-0 items-center justify-center">
                <Ionicons name="disc-outline" size={26} color={colors.primary} />
              </View>
              {cover ? (
                // Not expo-image, nor GameIcon: its pictures can't be copied into a marker on Android.
                <Image
                  source={{ uri: coverUrl(cover, 'cover_small') }}
                  style={{ width: '100%', height: '100%' }}
                  resizeMode="cover"
                  fadeDuration={0}
                  onLoad={done}
                  testID={`cover-${cover}`}
                />
              ) : null}
            </View>
          ))
          // Drawn last, the first is in front.
          .reverse()}
      </View>
    </Marker>
  );
}
