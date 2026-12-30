import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Linking, Pressable, View } from 'react-native';

import { cn, Text, useToast } from '@/components';
import { photoUrl } from '@/features/listings/photos';
import { currentLanguage, formatNumber, isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

const KB = 1024;
const MB = KB * KB;

function useFileSize(bytes: number) {
  const { t } = useTranslation();
  const [unit, size] = bytes >= MB ? ['mb', bytes / MB] : ['kb', Math.max(1, bytes / KB)];
  return t(`chat.files.${unit}`, { value: formatNumber(Math.round(size), currentLanguage()) });
}

/** A file in a message (#167). A tap downloads it through the phone's browser. */
export function MessageFile({
  file,
  mine,
  onLongPress,
}: {
  file: { path: string; name: string; size: number };
  mine: boolean;
  onLongPress: (() => void) | undefined;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const size = useFileSize(file.size);
  const [opening, setOpening] = useState(false);
  const color = mine ? colors['on-primary'] : colors.primary;
  const tone = mine ? 'text-on-primary' : undefined;
  const open = async () => {
    setOpening(true);
    try {
      await Linking.openURL(await photoUrl(file.path));
    } catch {
      toast.show(t('chat.files.failed'), 'error');
    } finally {
      setOpening(false);
    }
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('chat.files.open', { name: file.name })}
      disabled={opening}
      onPress={() => void open()}
      onLongPress={onLongPress}
      className="min-h-12 flex-row items-center gap-3 py-1"
      testID="chat-file"
    >
      {opening ? (
        <ActivityIndicator color={color} />
      ) : (
        <Ionicons name="document-outline" size={26} color={color} />
      )}
      <View className="shrink">
        <Text className={cn('font-medium', tone)} numberOfLines={2} ellipsizeMode="middle">
          {isolate(file.name)}
        </Text>
        <Text variant="caption" className={tone}>
          {size}
        </Text>
      </View>
    </Pressable>
  );
}

/** The file waiting to be sent, above the message box. */
export function FileToSend({
  file,
  sending,
  onRemove,
}: {
  file: { name: string; size: number };
  sending: boolean;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const size = useFileSize(file.size);
  return (
    <View
      className="mx-3 flex-row items-center gap-3 rounded-button bg-bg px-3 py-2"
      testID="chat-file-to-send"
    >
      <Ionicons name="document-outline" size={24} color={colors.primary} />
      <View className="flex-1">
        <Text numberOfLines={1} ellipsizeMode="middle">
          {isolate(file.name)}
        </Text>
        <Text variant="caption" tone="secondary">
          {size}
        </Text>
      </View>
      {sending ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('chat.files.remove')}
          onPress={onRemove}
          hitSlop={12}
          testID="chat-file-remove"
        >
          <Ionicons name="close" size={22} color={colors['text-primary']} />
        </Pressable>
      )}
    </View>
  );
}
