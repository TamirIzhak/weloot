import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** A long form whose main button stays in view below it, however far down it goes (owner, 2027-01-01). */
export function FormScreen({
  children,
  footer,
  testID,
}: {
  children: ReactNode;
  footer: ReactNode;
  testID?: string;
}) {
  const { bottom } = useSafeAreaInsets();
  return (
    <View className="flex-1">
      <ScrollView
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-6 px-4 py-4"
        testID={testID}
      >
        {children}
      </ScrollView>
      <View
        className="gap-2 border-t-[3px] border-border bg-bg px-4 pt-3"
        style={{ paddingBottom: bottom + 12 }}
      >
        {footer}
      </View>
    </View>
  );
}
