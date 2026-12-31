import { View } from 'react-native';

import { Text } from './Text';

/**
 * The console's name across the top of a cover, as on a real game's case: seen at a glance, in our own letters (makers'
 * logos are trademarks) and without another colour.
 */
export function CaseStrip({ label }: { label: string }) {
  return (
    <View className="h-[22px] items-center justify-center bg-primary px-0.5">
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        className="font-display text-[17px] leading-[20px] text-on-primary"
      >
        {label.replace(/^Xbox (?=Series)/, '')}
      </Text>
    </View>
  );
}
