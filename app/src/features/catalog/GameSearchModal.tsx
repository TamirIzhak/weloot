import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { GameRecord } from '@weloot/shared';

import { KeyboardView, Text } from '@/components';
import { colors } from '@/theme/tokens';

import { GameSearch } from './GameSearch';

/** The catalog search over the current page, to choose one game. */
export function GameSearchModal({
  visible,
  title,
  onSelect,
  onClose,
  testID,
}: {
  visible: boolean;
  title: string;
  onSelect: (game: GameRecord) => void;
  onClose: () => void;
  /** `<testID>-close` closes; the search is `<testID>-game`. */
  testID: string;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View className="flex-1 bg-bg" style={{ paddingTop: insets.top }}>
        <View className="flex-row items-center justify-between px-4 py-2">
          <Text variant="heading" className="flex-1">
            {title}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            onPress={onClose}
            className="h-12 w-12 items-center justify-center"
            testID={`${testID}-close`}
          >
            <Ionicons name="close" size={26} color={colors['text-primary']} />
          </Pressable>
        </View>
        <KeyboardView>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerClassName="px-4 pt-2"
            contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
          >
            <GameSearch autoFocus testID={`${testID}-game`} onSelect={onSelect} />
          </ScrollView>
        </KeyboardView>
      </View>
    </Modal>
  );
}
