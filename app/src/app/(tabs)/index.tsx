import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';

import { APP_NAME } from '@weloot/shared';

import { Button, Text, Screen } from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { FirebaseStatus } from '@/features/dev/FirebaseStatus';
import { SampleFeed } from '@/features/dev/SampleFeed';
import { HomeScreen, type HomeHandle } from '@/features/home/HomeScreen';
import { ProfileButton } from '@/features/home/ProfileButton';
import { PullArea } from '@/features/refresh/PullArea';
import { usePull } from '@/features/refresh/usePull';
import { isolate } from '@/i18n';
import { initFirebase } from '@/lib/firebase';
import { useHideOnScroll, useTabBarInset } from '@/navigation/TabBarVisibility';

/** A member is greeted, with their picture (the profile). A guest gets the stage at once, and only the picture's sign. */
function Top() {
  const { t } = useTranslation();
  const auth = useAuth();
  const name =
    auth.status === 'signedIn' && auth.profile.status === 'ready'
      ? auth.profile.profile.username
      : null;
  if (auth.status !== 'signedIn')
    return (
      <View className="absolute end-3 top-3 z-10">
        <ProfileButton />
      </View>
    );
  return (
    <View className="min-h-[60px] flex-row items-center gap-3 px-4 pt-2">
      <Text variant="title" numberOfLines={1} adjustsFontSizeToFit className="flex-1">
        {name ? t('home.hero.hello', { name: isolate(name) }) : APP_NAME}
      </Text>
      <ProfileButton />
    </View>
  );
}

/** Home tab: what happens in WeLoot (#22), plus development tools in dev builds. */
export default function Home() {
  const { t } = useTranslation();
  const router = useRouter();
  const home = useRef<HomeHandle>(null);
  const { list, ...pull } = usePull({
    load: async () => home.current?.load(),
    deal: () => home.current?.deal(),
  });
  const onScroll = useHideOnScroll(pull.scrollY);
  const bottomInset = useTabBarInset();

  return (
    <Screen topOnly>
      <PullArea pull={pull}>
        <GestureDetector gesture={pull.gesture}>
          <Animated.ScrollView
            ref={list}
            overScrollMode="never"
            bounces={false}
            onScroll={onScroll}
            scrollEventThrottle={16}
            contentContainerStyle={{ paddingBottom: bottomInset }}
            testID="home-scroll"
          >
            <Top />
            <HomeScreen
              ref={home}
              scrollY={pull.scrollY}
              onTop={() => list.current?.scrollTo({ y: 0, animated: false })}
            />
            {__DEV__ && (
              <View className="gap-4 px-4 pt-6">
                <FirebaseStatus emulatorHost={initFirebase()} />
                <Button
                  variant="secondary"
                  label={t('home.kitchenSink')}
                  onPress={() => router.push('/dev/kitchen-sink')}
                />
                <Button
                  variant="secondary"
                  label={t('listings.grid.devTitle')}
                  onPress={() => router.push('/dev/grid')}
                />
                <SampleFeed />
              </View>
            )}
          </Animated.ScrollView>
        </GestureDetector>
      </PullArea>
    </Screen>
  );
}
