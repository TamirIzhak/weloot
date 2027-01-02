import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Text } from '@/components';
import { cn } from '@/components/cn';
import { currentLanguage, formatNumber } from '@/i18n';

export type StashGroup = 'all' | 'lit' | 'dark';

/**
 * The kinds of games in one of the stash's lists, with how many there are of each (owner, 2027-01-02). A tap shows
 * only those. The `lit` ones are what has come of it: listed, or there to get.
 */
export function StashGroups({
  counts,
  labels,
  open,
  onOpen,
  testID,
}: {
  /** `null` while it isn't known. */
  counts: Record<StashGroup, number | null>;
  labels: Record<'lit' | 'dark', string>;
  open: StashGroup;
  onOpen: (group: StashGroup) => void;
  /** Each is `<testID>-<group>`. */
  testID: string;
}) {
  const { t } = useTranslation();
  const groups = ['all', 'lit', 'dark'] as const;
  return (
    <View className="flex-row gap-2">
      {groups.map((group) => {
        const count = counts[group];
        const label = group === 'all' ? t('stash.all') : labels[group];
        const selected = group === open;
        const n = count === null ? null : formatNumber(count, currentLanguage());
        return (
          <Pressable
            key={group}
            accessibilityRole="button"
            accessibilityLabel={n === null ? label : t('stash.count', { list: label, n })}
            accessibilityState={{ selected, disabled: !count }}
            disabled={!count}
            onPress={() => onOpen(group)}
            className={cn(
              'flex-1 items-center rounded-button border-2 px-1 py-1.5',
              selected
                ? 'border-primary bg-primary'
                : 'border-border bg-surface active:bg-surface-raised',
            )}
            testID={`${testID}-${group}`}
          >
            <Text
              className={cn(
                'font-display text-[26px] leading-[28px]',
                selected ? 'text-on-primary' : 'text-text-primary',
              )}
            >
              {n ?? '–'}
            </Text>
            <Text
              variant="caption"
              numberOfLines={1}
              className={selected ? 'text-on-primary' : 'text-text-secondary'}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
