import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';

import { PLATFORMS } from '@weloot/shared';

import { Text } from '@/components';
import { formatNumber, currentLanguage } from '@/i18n';
import { colors } from '@/theme/tokens';

import { useQuickMatchState } from './quickMatchApi';

/**
 * The consoles Quick Match shows games for, to change them. It names them, like the area on Home: a controller alone
 * didn't say what it was for (owner, 2026-12-31).
 */
export function ConsoleChip({ uid, onPress }: { uid: string; onPress: () => void }) {
  const { t } = useTranslation();
  const [first, ...more] = useQuickMatchState(uid)?.platforms ?? [];
  // Nothing chosen yet: the page itself is asking.
  if (!first) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={t('quickMatch.consoles')}
      onPress={onPress}
      hitSlop={8}
      className="flex-row items-center gap-1.5 rounded-chip border border-border bg-surface-raised px-3 py-1.5 active:bg-surface"
      testID="quick-match-consoles"
    >
      <Ionicons name="game-controller-outline" size={16} color={colors.accent} />
      <Text variant="caption" className="font-medium">
        {more.length > 0
          ? t('quickMatch.consolesMore', {
              console: PLATFORMS[first].label,
              n: formatNumber(more.length, currentLanguage()),
            })
          : PLATFORMS[first].label}
      </Text>
      <Ionicons name="chevron-down" size={14} color={colors['text-muted']} />
    </Pressable>
  );
}
