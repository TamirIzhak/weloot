import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/theme/tokens';

import { Button } from './Button';
import { Text } from './Text';

export type SheetAction = {
  label: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  danger?: boolean;
  /** Runs after the sheet closes, unless it opens another sheet in its place. */
  onPress: () => void;
  testID: string;
};

export type Sheet = {
  title: string;
  body?: string;
  actions: SheetAction[];
  /** What closing it means, when not just "Cancel". */
  cancel?: string;
};

/** A menu that rises from the bottom, in the app's own look (instead of the phone's gray dialogs). */
export function ActionSheet({ sheet, onClose }: { sheet: Sheet | null; onClose: () => void }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={sheet !== null}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View className="flex-1 justify-end bg-black/60">
        <Pressable
          className="flex-1"
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={onClose}
          testID="sheet-backdrop"
        />
        {sheet ? (
          <View
            className="gap-2 rounded-t-card border-x-[3px] border-t-[3px] border-border bg-surface px-4 pt-4"
            style={{ paddingBottom: Math.max(16, insets.bottom + 8) }}
            testID="sheet"
          >
            <Text variant="heading">{sheet.title}</Text>
            {sheet.body ? <Text tone="secondary">{sheet.body}</Text> : null}
            <View className="mt-1">
              {sheet.actions.map((action) => (
                <Pressable
                  key={action.testID}
                  accessibilityRole="button"
                  onPress={() => {
                    onClose();
                    action.onPress();
                  }}
                  className="min-h-14 flex-row items-center gap-3 rounded-button px-2 active:bg-surface-raised"
                  testID={action.testID}
                >
                  <Ionicons
                    name={action.icon}
                    size={22}
                    color={action.danger ? colors.danger : colors.primary}
                  />
                  <Text tone={action.danger ? 'danger' : 'primary'} className="flex-1 font-medium">
                    {action.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Button
              variant="secondary"
              label={sheet.cancel ?? t('common.cancel')}
              onPress={onClose}
              testID="sheet-cancel"
            />
          </View>
        ) : null}
      </View>
    </Modal>
  );
}
