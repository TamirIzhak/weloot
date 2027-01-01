import type { ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { cn } from './cn';

const TOP = { edges: ['top'] } as const;

/**
 * A screen without a header of its own, clear of the status bar (and, unless `topOnly`, of the phone's bar below).
 * Android's SafeAreaView learns its insets only after it's on screen, so a screen opened for the first time started
 * under the status bar and jumped (owner, 2027-01-01). The app knows them from the start.
 */
export function Screen({
  topOnly = false,
  className,
  children,
  testID,
}: {
  topOnly?: boolean;
  className?: string;
  children: ReactNode;
  testID?: string;
}) {
  const insets = useSafeAreaInsets();
  const classes = cn('flex-1 bg-bg', className);
  // iOS: a modal there is a sheet with insets of its own, known at once.
  if (Platform.OS === 'ios') {
    return (
      <SafeAreaView className={classes} {...(topOnly ? TOP : {})} testID={testID}>
        {children}
      </SafeAreaView>
    );
  }
  return (
    <View
      className={classes}
      style={{ paddingTop: insets.top, paddingBottom: topOnly ? 0 : insets.bottom }}
      testID={testID}
    >
      {children}
    </View>
  );
}
