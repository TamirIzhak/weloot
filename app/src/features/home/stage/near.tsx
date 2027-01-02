import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { GameIcon, Text } from '@/components';
import { coverUrl } from '@/features/catalog/igdbImages';
import { COVER, DOT } from '@/features/search/mapPoints';
import { currentLanguage } from '@/i18n';
import { colors } from '@/theme/tokens';

import { keys, out, pop } from './keys';
import { Layer, Phone, SCREEN, Tap, type Clock, type NearGame, type SceneProps } from './parts';

const SHOTS = {
  he: {
    list: require('../../../../assets/images/home/near-he.webp') as number,
    bar: require('../../../../assets/images/home/map-bar-he.webp') as number,
  },
  en: {
    list: require('../../../../assets/images/home/near-en.webp') as number,
    bar: require('../../../../assets/images/home/map-bar-en.webp') as number,
  },
};

/** The app's real sizes, on the phone's small screen. */
const SMALL = SCREEN.width / 390;
const PIN = { width: COVER.width * SMALL, height: COVER.height * SMALL };
const SPOT = DOT * SMALL;
/** On the phone's screen: the row above the map, and the map under it. */
const BAR = { top: 56, height: 26 };
const MAP_TOP = BAR.top + BAR.height + 2;
/** What the map closes in on, from its top. */
const CENTER_Y = 112;
const ZOOM = 3.2;

/** When: the map's button is pressed, the map is there, it's all the way in, a game is pressed. */
const PRESS = 1.35;
const SHOWN = 1.8;
const CLOSE = 4;
const PICK = 4.3;

/** Places around the middle of the map when it's all the way in, the closest first: nearer games are nearer. */
export const SPOTS = [
  { x: 2, y: 4 },
  { x: -36, y: -18 },
  { x: 34, y: -24 },
  { x: -32, y: 30 },
  { x: 6, y: -50 },
  { x: 38, y: 34 },
  { x: -4, y: 62 },
  { x: -66, y: 8 },
  { x: 72, y: 6 },
  { x: -42, y: -66 },
  { x: 50, y: -72 },
  { x: -48, y: 76 },
  { x: 80, y: -42 },
  { x: 54, y: 82 },
] as const;
/** With fewer games than this around, the scene isn't shown. */
export const NEAR_MIN = 4;
export const NEAR_MAX = SPOTS.length;

/** How close the map has to be for each place to have room for a cover: as on the real map, the first ones first. */
export const ROOM = SPOTS.map((spot, i) =>
  SPOTS.slice(0, i).reduce((zoom, other) => {
    const apart = Math.min(
      (PIN.width + 1) / Math.abs(spot.x - other.x),
      (PIN.height + 1) / Math.abs(spot.y - other.y),
    );
    return Math.max(zoom, apart * ZOOM);
  }, 0),
);

/** How close the map is, from 1. Even to the eye: each moment it grows by the same part. */
function zoomAt(t: number) {
  'worklet';
  return ZOOM ** keys(t, [SHOWN, CLOSE], [0, 1]);
}

/** From the list in Search to its map, and close in on the games listed around the viewer: real ones. */
export function Near({ clock, near }: SceneProps) {
  const shots = SHOTS[currentLanguage()];
  return (
    <>
      <Image
        source={require('../../../../assets/images/home/roads.png') as number}
        style={{ position: 'absolute', inset: 0 }}
        contentFit="cover"
        tintColor={colors['stage-road']}
        accessible={false}
      />
      <Layer
        clock={clock}
        top={74}
        pose={(t) => {
          'worklet';
          // Up, to reach the map's button; then near, to look at the map.
          return {
            y: keys(t, [0.6, 1.2, SHOWN, 2.9], [0, -104, -104, -8]),
            scale: keys(t, [SHOWN, 2.9], [1, 1.4]),
          };
        }}
      >
        <Phone clock={clock} shot={shots.list} yaw={-10}>
          <MapButton />
          <Tap clock={clock} at={PRESS - 0.28} x={0} y={BUTTON_Y} />
          <TownMap clock={clock} near={near} bar={shots.bar} />
        </Phone>
      </Layer>
    </>
  );
}

const BUTTON_Y = 384;

/** Search's own button for the map. */
function MapButton() {
  const { t } = useTranslation();
  return (
    <View
      style={{ position: 'absolute', top: BUTTON_Y - 13, left: 0, right: 0, alignItems: 'center' }}
    >
      <View className="h-[26px] flex-row items-center gap-1 rounded-[8px] border-2 border-border bg-surface-raised px-2.5">
        <GameIcon name="distance" size={12} />
        <Text className="font-display text-[13px] leading-[16px]" allowFontScaling={false}>
          {t('search.map.map')}
        </Text>
      </View>
    </View>
  );
}

function TownMap({ clock, near, bar }: { clock: Clock; near: readonly NearGame[]; bar: number }) {
  const shown = useAnimatedStyle(() => ({
    opacity: keys(clock.get(), [PRESS + 0.1, SHOWN], [0, 1]),
  }));
  const town = useAnimatedStyle(() => ({ transform: [{ scale: zoomAt(clock.get()) / ZOOM }] }));
  const width = SCREEN.width * ZOOM;
  const height = (width * 1800) / 1000;
  return (
    <Animated.View
      style={[
        { position: 'absolute', top: BAR.top, left: 0, right: 0, bottom: 0 },
        { backgroundColor: colors.bg },
        shown,
      ]}
    >
      <Image source={bar} style={{ width: SCREEN.width, height: BAR.height }} accessible={false} />
      <View
        style={{
          position: 'absolute',
          top: MAP_TOP - BAR.top,
          left: 0,
          right: 0,
          bottom: 0,
          overflow: 'hidden',
        }}
      >
        {/* As large as it gets, so it's sharp from close by. */}
        <Animated.View
          style={[
            {
              position: 'absolute',
              width,
              height,
              top: CENTER_Y - CENTER_Y * ZOOM,
              start: (SCREEN.width - width) / 2,
              transformOrigin: [width / 2, CENTER_Y * ZOOM, 0],
            },
            town,
          ]}
        >
          <Image
            source={require('../../../../assets/images/home/map.webp') as number}
            style={{ width, height }}
            accessible={false}
          />
        </Animated.View>
        {/* The closest last, over the others. */}
        {near
          .slice(0, NEAR_MAX)
          .map((game, i) => <Pin key={game.key} clock={clock} game={game} i={i} />)
          .reverse()}
      </View>
    </Animated.View>
  );
}

/** A game on the map: a dot until there's room for its cover. The closest one is pressed, and says how far it is. */
function Pin({ clock, game, i }: { clock: Clock; game: NearGame; i: number }) {
  const { x, y } = SPOTS[i] ?? SPOTS[0];
  const room = ROOM[i] ?? 0;
  const picked = i === 0;
  const place = useAnimatedStyle(() => {
    const far = zoomAt(clock.get()) / ZOOM;
    return { transform: [{ translateX: x * far }, { translateY: y * far }] };
  });
  const dot = useAnimatedStyle(() => ({ opacity: zoomAt(clock.get()) < room ? 1 : 0 }));
  const cover = useAnimatedStyle(() => {
    const t = clock.get();
    const zoom = zoomAt(t);
    return {
      opacity: zoom < room ? 0 : 1,
      transform: [
        {
          scale:
            keys(zoom, [room, room * 1.12], [0.6, 1], out) *
            (picked ? keys(t, [PICK, PICK + 0.3], [1, 1.25], pop) : 1),
        },
      ],
    };
  });
  const ring = useAnimatedStyle(() => ({
    opacity: picked && clock.get() >= PICK ? 1 : 0,
  }));
  const away = useAnimatedStyle(() => {
    const t = clock.get();
    return {
      opacity: keys(t, [PICK + 0.1, PICK + 0.2], [0, 1]),
      transform: [{ scale: keys(t, [PICK + 0.1, PICK + 0.5], [0.5, 1], pop) }],
    };
  });
  const middle = { position: 'absolute', inset: 0, alignItems: 'center' } as const;
  return (
    <Animated.View style={[{ ...middle, top: CENTER_Y, bottom: undefined, height: 0 }, place]}>
      <Animated.View style={[{ position: 'absolute', top: -SPOT / 2 }, dot]}>
        <View
          className="rounded-full border border-bg bg-primary"
          style={{ width: SPOT, height: SPOT }}
        />
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', top: -PIN.height / 2, ...PIN }, cover]}>
        <View className="flex-1 overflow-hidden rounded-[5px] border-[1.5px] border-primary bg-surface">
          {game.coverImageId ? (
            <Image
              source={coverUrl(game.coverImageId, 'cover_small')}
              style={{ flex: 1 }}
              contentFit="cover"
              accessible={false}
            />
          ) : null}
        </View>
        <Animated.View style={[{ position: 'absolute', inset: 0 }, ring]}>
          <View className="flex-1 rounded-[5px] border-[1.5px] border-text-primary" />
        </Animated.View>
      </Animated.View>
      {picked ? (
        <>
          <Tap clock={clock} at={PICK - 0.28} x={0} y={0} />
          <Animated.View style={[{ position: 'absolute', top: PIN.height / 2 + 1 }, away]}>
            <View className="rounded-[8px] bg-notice px-2">
              <Text
                className="font-display text-[17px] leading-[21px] text-on-notice"
                numberOfLines={1}
                allowFontScaling={false}
              >
                {game.distance}
              </Text>
            </View>
          </Animated.View>
        </>
      ) : null}
    </Animated.View>
  );
}
