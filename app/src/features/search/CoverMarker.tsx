import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { Image, View } from 'react-native';
import { Marker, type MapMarker } from 'react-native-maps';

import { coverUrl } from '@/features/catalog/igdbImages';
import { colors } from '@/theme/tokens';

import { COVER, DOT } from './mapPoints';

/** After a picture arrives, it still has to be drawn before the marker is copied to the map. */
const DRAWN_MS = 300;
/** The marker is copied again this long after its cover arrives: twice, for a phone that's slow to draw it. */
const REDRAW_MS = [50, DRAWN_MS];
/** A cover that didn't download is tried again after each of these. */
const RETRY_MS = [2_000, 6_000, 20_000];
/** Around a dot, so a finger finds it. */
const TOUCH = 30;

/**
 * A game on the map: its cover, or a gold dot where there's no room for one. The map shows a marker as a still
 * picture, so it's followed only for a moment after the cover arrives, however late: following every marker all the
 * time slows the map down. Until then there's a disc. Android stops following a marker by itself after its first
 * drawings, whatever it's told later, so a cover that arrives after them has to ask to be drawn.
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
  const marker = useRef<MapMarker>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  /** What the picture on the map shows; nothing was drawn yet at `null`. */
  const [drawn, setDrawn] = useState<boolean | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setDrawn(loaded), DRAWN_MS);
    return () => clearTimeout(timer);
  }, [loaded]);
  useEffect(() => {
    if (!loaded) return;
    const timers = REDRAW_MS.map((ms) => setTimeout(() => marker.current?.redraw(), ms));
    return () => timers.forEach(clearTimeout);
  }, [loaded]);
  useEffect(() => {
    const wait = RETRY_MS[tries];
    if (!failed || wait === undefined) return;
    const timer = setTimeout(() => {
      setFailed(false);
      setTries(tries + 1);
    }, wait);
    return () => clearTimeout(timer);
  }, [failed, tries]);

  return (
    <Marker
      ref={marker}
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
          className={`overflow-hidden rounded-[9px] border-2 bg-surface ${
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
              // A new one downloads again.
              key={tries}
              source={{ uri: coverUrl(cover, 'cover_small') }}
              style={{ width: '100%', height: '100%' }}
              resizeMode="cover"
              fadeDuration={0}
              onLoad={() => setLoaded(true)}
              onError={() => setFailed(true)}
              testID={`cover-${cover}`}
            />
          ) : null}
        </View>
      )}
    </Marker>
  );
}
