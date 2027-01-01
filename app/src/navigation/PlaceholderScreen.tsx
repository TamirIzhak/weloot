import type { ReactNode } from 'react';
import { View } from 'react-native';

import { EmptyState, Text, Screen } from '@/components';

import { useTabBarInset } from './TabBarVisibility';

export type PlaceholderScreenProps = {
  title: string;
  body: string;
  icon?: ReactNode;
  testID?: string;
  /** Extra actions shown under the message. */
  children?: ReactNode;
};

/** Temporary screen for a tab whose feature isn't built yet (the issue that builds it replaces this). */
export function PlaceholderScreen({ title, body, icon, testID, children }: PlaceholderScreenProps) {
  const bottom = useTabBarInset();
  return (
    <Screen topOnly testID={testID}>
      <View className="px-4 pt-2">
        <Text variant="heading">{title}</Text>
      </View>
      <View className="flex-1 justify-center" style={{ paddingBottom: bottom }}>
        <EmptyState title={title} body={body} icon={icon} />
        {children ? <View className="items-center gap-3 px-6">{children}</View> : null}
      </View>
    </Screen>
  );
}
