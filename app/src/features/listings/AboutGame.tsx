import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, View } from 'react-native';

import { Text } from '@/components';

/** Longer descriptions start folded. */
const FOLDED_LINES = 4;
const LONG_SUMMARY = 200;

/** What the game is, from IGDB, in English in both languages. A tap shows all of a long one. */
export function AboutGame({ summary }: { summary: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const long = summary.length > LONG_SUMMARY;
  return (
    <View className="gap-1.5" testID="listing-about">
      <Text variant="label" tone="secondary">
        {t('listings.detail.about')}
      </Text>
      <Text
        numberOfLines={long && !open ? FOLDED_LINES : undefined}
        // English reads from the left in Hebrew too. React Native swaps the sides in a right-to-left app.
        style={{ writingDirection: 'ltr', textAlign: I18nManager.isRTL ? 'right' : 'left' }}
      >
        {summary}
      </Text>
      {long ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setOpen(!open)}
          className="min-h-11 justify-center self-start"
          testID="listing-about-more"
        >
          <Text variant="label" tone="accent">
            {t(open ? 'listings.detail.aboutLess' : 'listings.detail.aboutMore')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
