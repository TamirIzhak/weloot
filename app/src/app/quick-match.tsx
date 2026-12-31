import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { useAuth } from '@/features/auth/AuthProvider';
import { useNews } from '@/features/news/news';
import { QuickMatchScreen } from '@/features/quickMatch/QuickMatchScreen';
import { colors } from '@/theme/tokens';

/** Quick Match (#181). `setup` opens it on the consoles ("My consoles" in the profile). */
export default function QuickMatchPage() {
  const { t } = useTranslation();
  const auth = useAuth();
  const { setup } = useLocalSearchParams<{ setup?: string }>();
  const [explaining, setExplaining] = useState(setup === '1');
  const noticeQuickMatch = useNews((s) => s.noticeQuickMatch);
  useEffect(() => {
    noticeQuickMatch();
  }, [noticeQuickMatch]);
  if (auth.status !== 'signedIn') return <Redirect href="/" />;
  return (
    <View className="flex-1 bg-bg">
      <Stack.Screen
        options={{
          title: t('quickMatch.title'),
          headerRight: () =>
            explaining ? null : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('quickMatch.info')}
                onPress={() => setExplaining(true)}
                hitSlop={12}
                className="h-11 w-11 items-center justify-center"
                testID="quick-match-info"
              >
                <Ionicons
                  name="information-circle-outline"
                  size={26}
                  color={colors['text-primary']}
                />
              </Pressable>
            ),
        }}
      />
      <QuickMatchScreen
        uid={auth.user.uid}
        explaining={explaining}
        onExplained={() => setExplaining(false)}
      />
    </View>
  );
}
