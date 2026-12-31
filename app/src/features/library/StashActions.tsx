import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button } from '@/components';

/** The two ways to fill the stash's lists: one game by search, or ten at a time in Quick Match. */
export function StashActions({ onAdd, addTestID }: { onAdd: () => void; addTestID: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <View className="flex-row gap-3">
      <Button
        variant="secondary"
        size="third"
        className="flex-1"
        label={t('library.add')}
        onPress={onAdd}
        testID={addTestID}
      />
      <Button
        variant="secondary"
        size="third"
        className="flex-1"
        label={t('quickMatch.title')}
        onPress={() => router.push('/quick-match')}
        testID="stash-quick-match"
      />
    </View>
  );
}
