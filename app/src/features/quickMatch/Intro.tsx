import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PLATFORM_KEYS, PLATFORMS, type PlatformKey } from '@weloot/shared';

import { Button, Chip, mediumIcon, Text } from '@/components';

/** Which consoles Quick Match asks about. Nothing to explain: the games and their buttons speak for themselves. */
export function Intro({
  chosen,
  onStart,
}: {
  chosen: readonly PlatformKey[];
  onStart: (platforms: PlatformKey[]) => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [platforms, setPlatforms] = useState<PlatformKey[]>([...chosen]);
  const ready = platforms.length > 0;
  return (
    <View className="flex-1" testID="quick-match-intro">
      <ScrollView className="flex-1" contentContainerClassName="gap-5 px-5 pb-5 pt-2">
        <View className="gap-2">
          <Text variant="heading">{t('quickMatch.intro.which')}</Text>
          <View className="flex-row flex-wrap gap-2">
            {PLATFORM_KEYS.map((key) => (
              <Chip
                key={key}
                icon={mediumIcon(key)}
                label={PLATFORMS[key].label}
                selected={platforms.includes(key)}
                onPress={() =>
                  setPlatforms((now) =>
                    now.includes(key) ? now.filter((k) => k !== key) : [...now, key],
                  )
                }
                testID={`quick-match-console-${key}`}
              />
            ))}
          </View>
        </View>
      </ScrollView>
      <View className="px-5 pt-3" style={{ paddingBottom: insets.bottom + 16 }}>
        <Button
          size="lg"
          disabled={!ready}
          label={t(ready ? 'quickMatch.intro.start' : 'quickMatch.intro.pick')}
          // In the app's order, so the first is the main one.
          onPress={() => onStart(PLATFORM_KEYS.filter((key) => platforms.includes(key)))}
          testID="quick-match-start"
        />
      </View>
    </View>
  );
}
