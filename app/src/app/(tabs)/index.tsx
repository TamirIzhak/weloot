import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { APP_NAME } from '@weloot/shared';

import { Button, Text } from '@/components';
import { FirebaseStatus } from '@/features/dev/FirebaseStatus';
import { SampleFeed } from '@/features/dev/SampleFeed';
import { HomeScreen } from '@/features/home/HomeScreen';
import { LocationChip } from '@/features/location/LocationChip';
import { useViewer } from '@/features/search/useViewer';
import { initFirebase } from '@/lib/firebase';
import { useHideOnScroll, useTabBarInset } from '@/navigation/TabBarVisibility';

const CHEST = require('../../../assets/images/chest.png') as number;

/** Home tab: the feed (#22), a shortcut to the want list for signed-in users, plus development tools in dev builds. */
export default function Home() {
  const { t } = useTranslation();
  const router = useRouter();
  const { uid } = useViewer();
  const onScroll = useHideOnScroll();
  const bottomInset = useTabBarInset();

  return (
    <SafeAreaView className="flex-1 bg-bg" edges={['top']}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerClassName="gap-6 pt-2"
        contentContainerStyle={{ paddingBottom: bottomInset }}
        testID="home-scroll"
      >
        <View className="gap-3 px-4">
          <View className="flex-row items-center justify-between">
            <Text variant="title" className="text-[46px] leading-[48px]" tone="accent">
              {APP_NAME}
            </Text>
            {uid ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('profile.games.wantlist')}
                onPress={() =>
                  router.push({ pathname: '/me/[section]', params: { section: 'wantlist' } })
                }
                hitSlop={4}
                className="min-w-14 items-center active:opacity-80"
                testID="home-wantlist"
              >
                <Image source={CHEST} style={{ width: 46, height: 46 }} accessible={false} />
                <Text variant="subheading" tone="accent" className="text-[18px] leading-[19px]">
                  {t('home.stash')}
                </Text>
              </Pressable>
            ) : null}
          </View>
          <LocationChip />
        </View>
        <HomeScreen />
        {__DEV__ && (
          <View className="gap-4 px-4">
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
    </SafeAreaView>
  );
}
