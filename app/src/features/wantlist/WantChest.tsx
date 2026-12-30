import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';

import { ChestIcon, cn, Text } from '@/components';

/** Puts a game in the stash (the want list, PRD W3) or takes it out: an empty chest, or a filled one. */
export function WantChest({
  wanted,
  title,
  onPress,
  labelled = false,
  className,
  testID,
}: {
  wanted: boolean;
  /** The game, for the screen-reader label. */
  title: string;
  onPress: () => void;
  /** Shows words under a larger chest, for the game page. */
  labelled?: boolean;
  className?: string;
  testID?: string;
}) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(wanted ? 'wantlist.remove' : 'wantlist.add', { title })}
      accessibilityState={{ selected: wanted }}
      onPress={onPress}
      hitSlop={8}
      className={cn(
        'items-center justify-center active:opacity-80',
        labelled ? 'min-w-16' : 'h-9 w-9 rounded-[10px] bg-bg/85',
        className,
      )}
      testID={testID}
    >
      <ChestIcon filled={wanted} size={labelled ? 38 : 26} />
      {labelled ? (
        <Text variant="subheading" tone="accent" className="text-[19px] leading-[20px]">
          {t(wanted ? 'wantlist.inStash' : 'wantlist.toStash')}
        </Text>
      ) : null}
    </Pressable>
  );
}
