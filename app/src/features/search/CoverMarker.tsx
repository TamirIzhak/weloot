import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { Marker } from 'react-native-maps';

import { coverUrl } from '@/features/catalog/igdbImages';
import { colors } from '@/theme/tokens';

import { COVER, DOT } from './mapPoints';

/** After a picture arrives, it still has to be drawn before the marker is copied to the map. */
const DRAWN_MS = 300;
/** Around a dot, so a finger finds it. */
const TOUCH = 30;

/**
 * A game on the map: its cover, or a gold dot where there's no room for one. The map shows a marker as a still
 * picture, so it's followed only for a moment after the cover arrives, however late: following every marker all the
 * time slows the map down. Until then there's a disc.
 */
export function CoverMarker({
  lat,
  lng,
  cover,
  dot,
  selected,
  label,
  onPress,
  testID,
}: {
  lat: number;
  lng: number;
  /** `null`: a game without a cover. */
  cover: string | null;
  dot: boolean;
  selected: boolean;
  label: string;
  onPress: () => void;
  testID: string;
}) {
  const [loaded, setLoaded] = useState(false);
  /** What the picture on the map shows; nothing was drawn yet at `null`. */
  const [drawn, setDrawn] = useState<boolean | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setDrawn(loaded), DRAWN_MS);
    return () => clearTimeout(timer);
  }, [loaded]);

  return (
    <Marker
      coordinate={{ latitude: lat, longitude: lng }}
      anchor={{ x: 0.5, y: 0.5 }}
      zIndex={selected ? 3 : dot ? 2 : 1}
      tracksViewChanges={drawn !== loaded}
      onPress={(event) => {
        event.stopPropagation();
        onPress();
      }}
      accessibilityLabel={label}
      testID={testID}
    >
      {dot ? (
        <View className="items-center justify-center" style={{ width: TOUCH, height: TOUCH }}>
          <View
            className="rounded-full border-2 border-bg bg-primary"
            style={{ width: DOT, height: DOT }}
          />
        </View>
      ) : (
        <View
          className={`overflow-hidden rounded-[9px] border-[3px] bg-surface ${
            selected ? 'border-text-primary' : 'border-primary'
          }`}
          style={COVER}
        >
          <View className="absolute inset-0 items-center justify-center">
            <Ionicons name="disc-outline" size={24} color={colors.primary} />
          </View>
          {cover ? (
            // Not expo-image, nor GameIcon: its pictures can't be copied into a marker on Android.
            <Image
              source={{ uri: coverUrl(cover, 'cover_small') }}
              style={{ width: '100%', height: '100%' }}
              resizeMode="cover"
              fadeDuration={0}
              onLoad={() => setLoaded(true)}
              testID={`cover-${cover}`}
            />
          ) : null}
        </View>
      )}
    </Marker>
  );
}
