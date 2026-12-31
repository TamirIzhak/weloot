import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { colors } from '@/theme/tokens';

import { useSuggestions, type Suggestion } from './suggestions';

/** A suggestion on Home with an X in its corner; the card leaves 44 points free there. */
export function Closable({
  suggestion,
  title,
  onGold = false,
  children,
}: {
  suggestion: Suggestion;
  /** What it closes, for screen readers. */
  title: string;
  onGold?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const shown = useSuggestions((s) => s.ready && s.closed[suggestion] === undefined);
  const close = useSuggestions((s) => s.close);
  if (!shown) return null;
  return (
    <View className="mx-4">
      {children}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('home.close', { title })}
        onPress={() => close(suggestion)}
        className="absolute end-0 top-0 h-11 w-11 items-center justify-center active:opacity-80"
        testID={`close-${suggestion}`}
      >
        <Ionicons
          name="close"
          size={22}
          color={onGold ? colors['on-primary'] : colors['text-secondary']}
        />
      </Pressable>
    </View>
  );
}
