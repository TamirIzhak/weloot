import { useTranslation } from 'react-i18next';
import { Switch, View } from 'react-native';

import { Text } from '@/components';
import { colors } from '@/theme/tokens';

/** Whether others can find a game of the user's: on with what it's offered for, or off and seen only by them. */
export function ListedSwitch({
  title,
  on,
  terms,
  busy = false,
  onChange,
  testID,
}: {
  title: string;
  on: boolean;
  terms?: string;
  busy?: boolean;
  onChange: (on: boolean) => void;
  testID: string;
}) {
  const { t } = useTranslation();
  return (
    <View className="flex-row items-center justify-between gap-2">
      <Text tone={on ? 'accent' : 'secondary'} className="shrink">
        {on ? t('library.listed', { terms }) : t('library.private')}
      </Text>
      <Switch
        value={on}
        onValueChange={onChange}
        disabled={busy}
        trackColor={{ true: colors.primary, false: colors.border }}
        thumbColor={colors['text-primary']}
        accessibilityLabel={t('library.list', { title })}
        testID={testID}
      />
    </View>
  );
}
