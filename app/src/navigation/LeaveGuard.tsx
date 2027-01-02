import Ionicons from '@expo/vector-icons/Ionicons';
import { usePathname, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { Text } from '@/components';
import { colors } from '@/theme/tokens';

/** How long the message stays, and Back leaves. */
export const LEAVE_MS = 3000;

/**
 * Android's Back never closes the app by surprise (owner, 2027-01-02): with nowhere to go back to, as on a page opened
 * from a link, it goes Home; on Home it says that another one leaves. It says so in the middle of the screen, in wine
 * and gold: it's about the app itself, not about something in it.
 */
export function LeaveGuard() {
  const { t } = useTranslation();
  const router = useRouter();
  const path = usePathname();
  const [asked, setAsked] = useState(false);
  // Gone to another page meanwhile: it isn't about leaving any more.
  const shown = asked && path === '/';

  useEffect(() => {
    if (!asked) return;
    const timer = setTimeout(() => setAsked(false), LEAVE_MS);
    return () => clearTimeout(timer);
  }, [asked]);

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      // Pages and tabs go back by themselves.
      if (router.canGoBack()) return false;
      if (path !== '/') {
        router.replace('/');
        return true;
      }
      setAsked(!shown);
      return !shown;
    });
    return () => back.remove();
  }, [path, router, shown]);

  if (!shown) return null;
  return (
    <Animated.View
      entering={FadeIn.duration(150)}
      exiting={FadeOut.duration(150)}
      pointerEvents="none"
      style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}
      testID="leave"
    >
      <View className="flex-1 items-center justify-center bg-bg/70 px-8">
        <View
          accessibilityLiveRegion="assertive"
          accessibilityRole="alert"
          className="items-center gap-3 rounded-3xl border-2 border-primary bg-header px-8 py-6"
        >
          <Ionicons name="exit-outline" size={44} color={colors.primary} />
          <Text variant="title" className="text-center">
            {t('common.backAgain')}
          </Text>
        </View>
      </View>
    </Animated.View>
  );
}
