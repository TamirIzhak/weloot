import { useEffect } from 'react';
import { Image, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { APP_NAME } from '@weloot/shared';

import { Text } from '@/components';

/** Shown while the app checks whether the user is signed in (PRD §9-A). The chest and wordmark fade and scale in. */
export function Splash() {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (!reduceMotion) progress.set(withTiming(1, { duration: 500 }));
  }, [progress, reduceMotion]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ scale: withSpring(0.9 + progress.get() * 0.1) }],
  }));

  return (
    <View className="flex-1 items-center justify-center bg-bg" testID="splash">
      <Animated.View style={style} className="items-center">
        <Image
          source={require('../../../assets/images/splash-icon.png')}
          style={{ width: 160, height: 160 }}
          accessible={false}
        />
        <Text variant="title" className="text-[44px] leading-[56px] text-center" tone="accent">
          {APP_NAME}
        </Text>
      </Animated.View>
    </View>
  );
}
