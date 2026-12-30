import { useState, type Ref } from 'react';
import { TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native';

import { colors } from '@/theme/tokens';

import { cn } from './cn';
import { Text } from './Text';

export type InputProps = Omit<TextInputProps, 'style' | 'placeholderTextColor'> & {
  label: string;
  /** Validation message; shows the field in the error state. */
  error?: string;
  helper?: string;
  /** Leaves the label to screen readers, where the placeholder says enough. */
  hideLabel?: boolean;
  className?: string;
  ref?: Ref<TextInputInstance>;
};

/** Labeled text field with helper and error text. Text aligns to the start side, so it follows RTL. */
export function Input({
  label,
  error,
  helper,
  hideLabel = false,
  className,
  onFocus,
  onBlur,
  testID,
  ...props
}: InputProps) {
  const [focused, setFocused] = useState(false);
  const message = error ?? helper;
  return (
    <View className={cn('gap-1.5', className)}>
      {hideLabel ? null : (
        <Text variant="label" tone="secondary">
          {label}
        </Text>
      )}
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={message}
        placeholderTextColor={colors['text-muted']}
        selectionColor={colors.primary}
        // Longer texts start at the top of their taller box.
        textAlignVertical={props.multiline ? 'top' : 'center'}
        testID={testID}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        className={cn(
          props.multiline ? 'min-h-24 py-3' : 'h-12',
          'rounded-button bg-surface px-4 font-sans text-[16px] text-text-primary border-[3px]',
          error ? 'border-danger' : focused ? 'border-primary' : 'border-border',
        )}
        {...props}
      />
      {message ? (
        <Text
          variant="caption"
          tone={error ? 'danger' : 'muted'}
          accessibilityLiveRegion={error ? 'polite' : 'none'}
          testID={testID ? `${testID}-message` : undefined}
        >
          {message}
        </Text>
      ) : null}
    </View>
  );
}
