import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PLATFORM_KEYS, PLATFORMS, type PlatformKey } from '@weloot/shared';

import { Button, Chip, cn, mediumIcon, Text } from '@/components';

const ANSWERS = ['want', 'have', 'skip'] as const;

/** What Quick Match is for, what each answer does, which consoles to ask about, and how the games are chosen. */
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
        <View className="gap-1.5">
          <Text variant="title" tone="accent">
            {t('quickMatch.intro.title')}
          </Text>
          <Text tone="secondary">{t('quickMatch.intro.body')}</Text>
        </View>
        <View className="gap-2.5">
          {ANSWERS.map((answer) => (
            <View key={answer} className="flex-row items-center gap-3.5">
              <View
                className={cn(
                  'w-[108px] items-center rounded-button border-[3px] px-1 py-2',
                  answer === 'want' ? 'border-primary bg-primary' : 'border-border bg-surface',
                )}
              >
                <Text
                  variant="subheading"
                  className={answer === 'want' ? 'text-on-primary' : 'text-text-primary'}
                >
                  {t(`quickMatch.${answer}`)}
                </Text>
              </View>
              <Text variant="caption" tone="secondary" className="flex-1">
                {t(`quickMatch.intro.${answer}`)}
              </Text>
            </View>
          ))}
        </View>
        <View className="gap-2">
          <View>
            <Text variant="subheading">{t('quickMatch.intro.which')}</Text>
            <Text variant="caption" tone="secondary">
              {t('quickMatch.intro.once')}
            </Text>
          </View>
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
        <View className="gap-1 border-t-2 border-surface-raised pt-3.5">
          <Text variant="subheading">{t('quickMatch.intro.how')}</Text>
          <Text variant="caption" tone="secondary">
            {t('quickMatch.intro.howBody')}
          </Text>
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
