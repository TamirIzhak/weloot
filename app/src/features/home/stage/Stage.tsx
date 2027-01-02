import { Image } from 'expo-image';
import { useEffect, useEffectEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { cn, Text } from '@/components';
import type { CoverGame } from '@/features/catalog/GameCovers';
import { isRTLLanguage, currentLanguage } from '@/i18n';
import { colors } from '@/theme/tokens';

import { NEAR_MIN } from './near';
import { STAGE_FRAME, STAGE_HEIGHT, TITLE_ROOM, type NearGame } from './parts';
import { SCENES, type Scene } from './scenes';

/**
 * Home's stage for who isn't in yet (owner, 2027-01-01, from a mock-up): what WeLoot is for, in four scenes with the
 * app's own screens, one after another. A swipe or a dot goes to another. Drawn here rather than played from videos, so
 * it weighs little. It stops while `playing` is off, and shows still pictures with reduced motion.
 */
export function Stage({
  playing,
  near,
  listed,
}: {
  playing: boolean;
  near: readonly NearGame[];
  listed: readonly CoverGame[];
}) {
  const { t } = useTranslation();
  const calm = useReducedMotion();
  // "Right by you" only where it's true.
  const scenes = SCENES.filter(({ key }) => key !== 'near' || near.length >= NEAR_MIN);
  /** The one that plays, over the one before it. `id` starts a scene again when it comes back. */
  const [shown, setShown] = useState<{ id: number; key: Scene['key'] }[]>([
    { id: 0, key: SCENES[0]?.key ?? 'deal' },
  ]);
  const now = shown[shown.length - 1];
  const turn = Math.max(
    0,
    scenes.findIndex(({ key }) => key === now?.key),
  );
  const go = (to: number) => {
    const next = scenes[(to + scenes.length) % scenes.length];
    if (!next) return;
    setShown((all) => {
      const last = all[all.length - 1];
      return [...(last ? [last] : []), { id: (last?.id ?? 0) + 1, key: next.key }];
    });
  };
  const ahead = isRTLLanguage(currentLanguage()) ? 1 : -1;
  const swipe = Gesture.Pan()
    .activeOffsetX([-20, 20])
    .failOffsetY([-12, 12])
    .onEnd(({ translationX }) => {
      if (Math.abs(translationX) > 30) scheduleOnRN(go, turn + Math.sign(translationX) * ahead);
    });
  const key = scenes[turn]?.key ?? 'deal';
  const title = `${t(`home.stage.${key}.title`)}. ${t(`home.stage.${key}.body`)}`;

  return (
    <View>
      <GestureDetector gesture={swipe}>
        <View
          style={{ height: STAGE_HEIGHT }}
          className="overflow-hidden"
          accessible
          accessibilityRole="header"
          accessibilityLabel={title}
          testID="home-stage"
        >
          <View style={STAGE_FRAME}>
            {shown.map(({ id, key }, i) => {
              const scene = SCENES.find((s) => s.key === key);
              const last = i === shown.length - 1;
              return scene ? (
                <Animated.View
                  key={id}
                  // Not the first one: the page opens with it.
                  {...(id > 0 && !calm ? { entering: FadeIn.duration(450) } : {})}
                  style={{ position: 'absolute', inset: 0, backgroundColor: colors[scene.ground] }}
                  pointerEvents="none"
                >
                  <Playing
                    scene={scene}
                    playing={playing && last}
                    calm={calm}
                    near={near}
                    listed={listed}
                    onEnd={() => go(turn + 1)}
                  />
                </Animated.View>
              ) : null;
            })}
          </View>
        </View>
      </GestureDetector>
      <View className="flex-row justify-center">
        {scenes.map(({ key }, i) => (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityState={{ selected: i === turn }}
            accessibilityLabel={t(`home.stage.${key}.body`)}
            onPress={() => go(i)}
            className="h-9 w-11 items-center justify-center"
            testID={`home-stage-${key}`}
          >
            <View
              className={cn('h-2.5 rounded-full', i === turn ? 'w-7 bg-notice' : 'w-2.5 bg-border')}
            />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function Playing({
  scene,
  playing,
  calm,
  near,
  listed,
  onEnd,
}: {
  scene: Scene;
  playing: boolean;
  calm: boolean;
  near: readonly NearGame[];
  listed: readonly CoverGame[];
  onEnd: () => void;
}) {
  const { t } = useTranslation();
  const { Play, lasts } = scene;
  const clock = useSharedValue(calm ? scene.still : 0);
  const ended = useEffectEvent(onEnd);
  useEffect(() => {
    if (!playing || calm) return;
    const done = () => ended();
    // From where it stopped.
    const left = Math.max(0, lasts - clock.get()) * 1000;
    clock.set(
      withTiming(lasts, { duration: left, easing: Easing.linear }, (finished) => {
        if (finished) scheduleOnRN(done);
      }),
    );
    return () => cancelAnimation(clock);
  }, [playing, calm, clock, lasts]);
  return (
    <>
      <View style={{ position: 'absolute', top: TITLE_ROOM, left: 0, right: 0, bottom: 0 }}>
        <Play clock={clock} near={near} listed={listed} />
      </View>
      {/* The title stays readable over the phone as it comes near. */}
      <Image
        source={require('../../../../assets/images/home/fade.png') as number}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 116 }}
        contentFit="fill"
        tintColor={colors[scene.ground]}
        accessible={false}
      />
      <View className="absolute inset-x-[76px] top-3">
        <Text
          variant="title"
          className={cn(
            'text-center text-[36px] leading-[42px]',
            scene.light ? 'text-header-deep' : 'text-text-primary',
          )}
          allowFontScaling={false}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {t(`home.stage.${scene.key}.title`)}
        </Text>
        <Text
          className={cn(
            'text-center font-bold text-[19px] leading-[24px]',
            scene.light ? 'text-header-deep' : 'text-notice',
          )}
          allowFontScaling={false}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {t(`home.stage.${scene.key}.body`)}
        </Text>
      </View>
    </>
  );
}
