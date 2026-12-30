import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useKeyboardSpace } from './useKeyboardSpace';

/** A full screen that ends where the keyboard starts, so the field being typed in stays in view. */
export function KeyboardView({ children }: { children: ReactNode }) {
  return (
    <View className="flex-1 bg-bg" style={{ paddingBottom: useKeyboardSpace() }}>
      {children}
    </View>
  );
}
