import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dimensions, Pressable, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { APP_NAME } from '@weloot/shared';

import { Button, Text } from '@/components';
import { FirebaseStatus } from '@/features/dev/FirebaseStatus';
import { SampleFeed } from '@/features/dev/SampleFeed';
import { HomeScreen, type HomeHandle } from '@/features/home/HomeScreen';
import { NameStage } from '@/features/home/nameStage';
import { NameStageContext } from '@/features/home/ScrollingName';
import { StashButton } from '@/features/home/StashButton';
import { LocationChip } from '@/features/location/LocationChip';
import { PullArea } from '@/features/refresh/PullArea';
import { usePull } from '@/features/refresh/usePull';
import { useViewer } from '@/features/search/useViewer';
import { initFirebase } from '@/lib/firebase';
import { useHideOnScroll, useTabBarInset } from '@/navigation/TabBarVisibility';

/** Where a name has to be to scroll: below the search box that stays on top, above the tab bar. */
const nameArea = () => {
  const { width, height } = Dimensions.get('window');
  return { width, top: 120, bottom: height - 120 };
};

/**
 * Home tab: one row with the name, the area and the stash, a search box that stays while scrolling, then the feed
 * (#22), plus development tools in dev builds.
 */
export default function Home() {
  const { t } = useTranslation();
  const router = useRouter();
  const { uid } = useViewer();
  const home = useRef<HomeHandle>(null);
  const { list, ...pull } = usePull({
    load: async () => home.current?.load(),
    deal: () => home.current?.deal(),
  });
  const onScroll = useHideOnScroll(pull.scrollY);
  const bottomInset = useTabBarInset();
  const [stage] = useState(() => new NameStage(nameArea));
  useFocusEffect(
    useCallback(() => {
      stage.settled();
      return () => stage.hush();
    }, [stage]),
  );

  return (
    <SafeAreaView className="flex-1 bg-bg" edges={['top']}>
      <NameStageContext.Provider value={stage}>
        <PullArea pull={pull}>
          <GestureDetector gesture={pull.gesture}>
            <Animated.ScrollView
              ref={list}
              overScrollMode="never"
              bounces={false}
              onScroll={onScroll}
              scrollEventThrottle={16}
              onScrollBeginDrag={() => stage.hush()}
              onScrollEndDrag={() => stage.settled()}
              onMomentumScrollEnd={() => stage.settled()}
              stickyHeaderIndices={[1]}
              contentContainerStyle={{ paddingBottom: bottomInset }}
              testID="home-scroll"
            >
              <View className="min-h-[60px] flex-row items-center gap-3 px-4 pt-1">
                <Text variant="title" className="text-[40px] leading-[42px]" tone="accent">
                  {APP_NAME}
                </Text>
                <View className="flex-1">
                  <LocationChip />
                </View>
                {uid ? <StashButton uid={uid} /> : null}
              </View>
              <View className="bg-bg px-4 pb-3 pt-2">
                <Pressable
                  accessibilityRole="search"
                  accessibilityLabel={t('home.search')}
                  // The number makes every tap a new request to type, also after coming back.
                  onPress={() =>
                    router.push({ pathname: '/search', params: { type: String(Date.now()) } })
                  }
                  className="h-12 justify-center rounded-button border-[3px] border-border bg-surface px-4 active:bg-surface-raised"
                  testID="home-search"
                >
                  <Text tone="secondary" numberOfLines={1}>
                    {t('home.search')}
                  </Text>
                </Pressable>
              </View>
              <HomeScreen ref={home} />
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
      </NameStageContext.Provider>
    </SafeAreaView>
  );
}
