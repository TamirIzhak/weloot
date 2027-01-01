import { PLATFORMS, type PlatformFamily, type PlatformKey } from '@weloot/shared';
import { View } from 'react-native';

import { cn } from './cn';
import { Text } from './Text';

const FAMILY_BG: Record<PlatformFamily, string> = {
  ps: 'bg-console-ps',
  nintendo: 'bg-console-nintendo',
  xbox: 'bg-console-xbox',
};

/**
 * The console's name across the top of a cover, as on a real game's case, in its maker's kind of colour so it's told
 * at a glance and gold stays for what's ours. In our own letters and shades: makers' logos are trademarks.
 */
export function CaseStrip({ platform }: { platform: PlatformKey }) {
  const { family, label } = PLATFORMS[platform];
  return (
    <View
      className={cn('h-[22px] items-center justify-center px-0.5', FAMILY_BG[family])}
      testID={`case-strip-${family}`}
    >
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        className="font-display text-[17px] leading-[20px] text-on-console"
      >
        {label.replace(/^Xbox (?=Series)/, '')}
      </Text>
    </View>
  );
}
