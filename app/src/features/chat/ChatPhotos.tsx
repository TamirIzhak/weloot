import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { cn } from '@/components';
import { photoUrl } from '@/features/listings/photos';
import { colors } from '@/theme/tokens';

const FILL = { width: '100%', height: '100%' } as const;
/** How much bigger a tap makes an open photo: enough to read a receipt. */
const ZOOM = 2.5;

/** The photos of a message (#167): one large, more side by side. A tap opens one over the whole screen. */
export function MessagePhotos({
  paths,
  onLongPress,
}: {
  paths: readonly string[];
  onLongPress: (() => void) | undefined;
}) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <View className="flex-row flex-wrap gap-1">
      {paths.map((path) => (
        <ChatPhoto
          key={path}
          path={path}
          large={paths.length === 1}
          onOpen={setOpen}
          onLongPress={onLongPress}
        />
      ))}
      {open ? <PhotoViewer url={open} onClose={() => setOpen(null)} /> : null}
    </View>
  );
}

function ChatPhoto({
  path,
  large,
  onOpen,
  onLongPress,
}: {
  path: string;
  large: boolean;
  onOpen: (url: string) => void;
  onLongPress: (() => void) | undefined;
}) {
  const { t } = useTranslation();
  // `null` when it can't be opened, e.g. the sender deleted their account.
  const [url, setUrl] = useState<string | null | undefined>();
  useEffect(() => {
    let cancelled = false;
    photoUrl(path).then(
      (value) => {
        if (!cancelled) setUrl(value);
      },
      () => {
        if (!cancelled) setUrl(null);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [path]);
  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={t(url === null ? 'chat.photos.gone' : 'chat.photos.open')}
      disabled={!url}
      onPress={() => url && onOpen(url)}
      onLongPress={onLongPress}
      className={cn(
        'items-center justify-center overflow-hidden rounded-button bg-bg',
        large ? 'h-56 w-56' : 'h-28 w-28',
      )}
      testID="chat-photo"
    >
      {url ? (
        <Image source={url} style={FILL} contentFit="cover" />
      ) : url === null ? (
        <Ionicons name="image-outline" size={28} color={colors['text-secondary']} />
      ) : (
        <ActivityIndicator color={colors.primary} />
      )}
    </Pressable>
  );
}

function PhotoViewer({ url, onClose }: { url: string; onClose: () => void }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [zoomed, setZoomed] = useState(false);
  const scale = zoomed ? ZOOM : 1;
  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View className="flex-1 bg-black" testID="photo-viewer">
        <ScrollView>
          <ScrollView horizontal>
            <Pressable
              accessibilityRole="imagebutton"
              accessibilityLabel={t(zoomed ? 'chat.photos.zoomOut' : 'chat.photos.zoomIn')}
              onPress={() => setZoomed(!zoomed)}
              style={{ width: width * scale, height: height * scale }}
              testID="photo-zoom"
            >
              <Image source={url} style={FILL} contentFit="contain" />
            </Pressable>
          </ScrollView>
        </ScrollView>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={onClose}
          className="absolute start-4 h-12 w-12 items-center justify-center rounded-button bg-bg/80"
          style={{ top: insets.top + 8 }}
          testID="photo-close"
        >
          <Ionicons name="close" size={26} color={colors['text-primary']} />
        </Pressable>
      </View>
    </Modal>
  );
}

/** Photos waiting to be sent, above the message box. */
export function PhotosToSend({
  uris,
  sending,
  onRemove,
}: {
  uris: readonly string[];
  sending: boolean;
  onRemove: (uri: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerClassName="gap-2 px-3"
      testID="chat-photos-to-send"
    >
      {uris.map((uri) => (
        <View key={uri} className="h-20 w-20 overflow-hidden rounded-button bg-bg">
          <Image source={uri} style={FILL} contentFit="cover" />
          {sending ? (
            <View className="absolute inset-0 items-center justify-center bg-bg/60">
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('listings.photos.remove')}
              onPress={() => onRemove(uri)}
              hitSlop={10}
              className="absolute end-1 top-1 rounded-full bg-bg/80 p-1"
              testID="chat-photo-remove"
            >
              <Ionicons name="close" size={16} color={colors['text-primary']} />
            </Pressable>
          )}
        </View>
      ))}
    </ScrollView>
  );
}
