import { useRouter } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable } from 'react-native';

import { cn } from '@/components';

/** Whoever is shown in it, tapped, opens their page: their trust signals and their games. */
export function PersonLink({
  uid,
  className,
  ...props
}: { uid: string } & Omit<ComponentProps<typeof Pressable>, 'onPress'>) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={6}
      testID={`person-${uid}`}
      {...props}
      onPress={() => router.push({ pathname: '/people/[id]', params: { id: uid } })}
      className={cn('active:opacity-80', className)}
    />
  );
}
