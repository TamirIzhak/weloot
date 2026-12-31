import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable } from 'react-native';

import { colors } from '@/theme/tokens';

import { cn } from './cn';

/** Signs everyone knows from other apps. Anything else is a `Button` with a word. */
const SIGNS = {
  edit: 'pencil',
  more: 'ellipsis-horizontal',
  share: 'share-social-outline',
  remove: 'trash-outline',
  camera: 'camera-outline',
  gallery: 'images-outline',
} as const;

/** A button that needs no word (owner, 2026-12-31). */
export function IconButton({
  sign,
  label,
  onPress,
  expanded,
  disabled = false,
  className,
  testID,
}: {
  sign: keyof typeof SIGNS;
  /** For screen readers: what it does. */
  label: string;
  onPress: () => void;
  expanded?: boolean;
  disabled?: boolean;
  className?: string;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded, disabled }}
      disabled={disabled}
      onPress={onPress}
      className={cn(
        'h-12 min-w-[48px] items-center justify-center rounded-button border-[3px] border-border bg-surface active:bg-surface-raised',
        disabled && 'opacity-50',
        className,
      )}
      testID={testID}
    >
      <Ionicons name={SIGNS[sign]} size={21} color={colors['text-primary']} />
    </Pressable>
  );
}
