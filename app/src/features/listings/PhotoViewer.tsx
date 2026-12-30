import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { colors } from '@/theme/tokens';

import { PhotoPager } from './PhotoPager';

const MAX_ZOOM = 5;
const TAP_ZOOM = 2.5;

/** How far a zoomed picture can be moved before its edge would leave the screen's. */
export function panLimit(offset: number, size: number, scale: number): number {
  'worklet';
  const limit = (size * (scale - 1)) / 2;
  return Math.min(limit, Math.max(-limit, offset));
}

/** A listing's pictures over the whole screen: swipe between them, pinch or tap twice to look closer. */
export function PhotoViewer({
  images,
  start,
  onClose,
}: {
  images: readonly string[];
  /** The picture to open on; `null` keeps it closed. */
  start: number | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [zoomed, setZoomed] = useState(false);
  const close = () => {
    setZoomed(false);
    onClose();
  };
  return (
    <Modal
      visible={start !== null}
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}
    >
      {/* A modal is a window of its own on Android: gestures need their root in it. */}
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
        {start !== null ? (
          <View className="flex-1 justify-center" testID="photo-viewer">
            <PhotoPager
              large
              count={images.length}
              width={width}
              height={height - insets.top - insets.bottom}
              start={start}
              locked={zoomed}
              renderPicture={(i) => (
                <ZoomPicture
                  source={images[i] ?? ''}
                  label={t('listings.detail.photoLabel', { n: i + 1, total: images.length })}
                  width={width}
                  height={height - insets.top - insets.bottom}
                  zoomed={zoomed}
                  onZoomed={setZoomed}
                />
              )}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              onPress={close}
              className="absolute end-3 h-12 w-12 items-center justify-center rounded-full bg-bg/80"
              style={{ top: insets.top + 8 }}
              testID="photo-viewer-close"
            >
              <Ionicons name="close" size={28} color={colors['text-primary']} />
            </Pressable>
          </View>
        ) : null}
      </GestureHandlerRootView>
    </Modal>
  );
}

function ZoomPicture({
  source,
  label,
  width,
  height,
  zoomed,
  onZoomed,
}: {
  source: string;
  label: string;
  width: number;
  height: number;
  zoomed: boolean;
  onZoomed: (zoomed: boolean) => void;
}) {
  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const from = useSharedValue({ scale: 1, x: 0, y: 0 });
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() }],
  }));
  const remember = () => {
    'worklet';
    from.set({ scale: scale.get(), x: x.get(), y: y.get() });
  };
  const zoomTo = (to: number, toX: number, toY: number) => {
    'worklet';
    scale.set(withTiming(to));
    x.set(withTiming(panLimit(toX, width, to)));
    y.set(withTiming(panLimit(toY, height, to)));
    scheduleOnRN(onZoomed, to > 1);
  };

  const pinch = Gesture.Pinch()
    .onStart(remember)
    .onUpdate((event) => {
      const to = Math.min(MAX_ZOOM, Math.max(1, from.get().scale * event.scale));
      // What's between the fingers stays between them.
      const grow = to / from.get().scale;
      const focal = { x: event.focalX - width / 2, y: event.focalY - height / 2 };
      scale.set(to);
      x.set(panLimit(from.get().x * grow + focal.x * (1 - grow), width, to));
      y.set(panLimit(from.get().y * grow + focal.y * (1 - grow), height, to));
    })
    .onEnd(() => {
      if (scale.get() < 1.05) zoomTo(1, 0, 0);
      else scheduleOnRN(onZoomed, true);
    });
  const pan = Gesture.Pan()
    .enabled(zoomed)
    .onStart(remember)
    .onUpdate((event) => {
      x.set(panLimit(from.get().x + event.translationX, width, scale.get()));
      y.set(panLimit(from.get().y + event.translationY, height, scale.get()));
    });
  const twice = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd((event) => {
      if (scale.get() > 1) zoomTo(1, 0, 0);
      else {
        const grow = 1 - TAP_ZOOM;
        zoomTo(TAP_ZOOM, (event.x - width / 2) * grow, (event.y - height / 2) * grow);
      }
    });

  return (
    <GestureDetector gesture={Gesture.Simultaneous(pinch, pan, twice)}>
      <View style={{ width, height }} collapsable={false}>
        <Animated.View style={[{ flex: 1 }, style]}>
          <Image
            source={source}
            style={{ width: '100%', height: '100%' }}
            contentFit="contain"
            accessibilityLabel={label}
          />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
