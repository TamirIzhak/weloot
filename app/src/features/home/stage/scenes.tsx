import { Image } from 'expo-image';
import type { ReactElement } from 'react';
import { Text as RNText, View } from 'react-native';
import { useDerivedValue } from 'react-native-reanimated';

import { PriceTag, Sign, Text } from '@/components';
import { coverHeight, GameCover, type CoverGame } from '@/features/catalog/GameCovers';
import { GoldChest } from '@/features/wantlist/GoldChest';
import { currentLanguage, formatPrice } from '@/i18n';
import { colors, type ColorToken } from '@/theme/tokens';

import { fall, keys, out, pop } from './keys';
import { Confetti, Layer, Phone, Rays, Tap, type Clock } from './parts';

/** The app's own screens, as they are (scripts of the preview; taken again when they change much). */
const SHOTS = {
  he: {
    offer: require('../../../../assets/images/home/offer-he.webp') as number,
    game: require('../../../../assets/images/home/game-he.webp') as number,
    near: require('../../../../assets/images/home/near-he.webp') as number,
    stash: require('../../../../assets/images/home/stash-he.webp') as number,
  },
  en: {
    offer: require('../../../../assets/images/home/offer-en.webp') as number,
    game: require('../../../../assets/images/home/game-en.webp') as number,
    near: require('../../../../assets/images/home/near-en.webp') as number,
    stash: require('../../../../assets/images/home/stash-en.webp') as number,
  },
};
const shots = () => SHOTS[currentLanguage()];

/** The two in the offer on the phone's screen. */
const GIVEN: CoverGame = {
  key: 'given',
  gameTitle: 'God of War Ragnarök',
  platform: 'ps5',
  coverImageId: 'co5s5v',
};
const GOT: CoverGame = {
  key: 'got',
  gameTitle: 'Elden Ring',
  platform: 'ps4',
  coverImageId: 'co4jni',
};
/** What falls into the chest while nobody lists enough. */
const WELL_KNOWN: readonly CoverGame[] = [
  GOT,
  GIVEN,
  { key: 'k1', gameTitle: 'Spider-Man 2', platform: 'ps5', coverImageId: 'co79vq' },
  { key: 'k2', gameTitle: 'Mario Kart 8', platform: 'switch', coverImageId: 'co213p' },
  { key: 'k3', gameTitle: 'Halo Infinite', platform: 'xbox_series', coverImageId: 'co2dto' },
];

/** A listed game near the viewer, and how far. */
export type NearGame = CoverGame & { distance: string };

export type SceneProps = {
  clock: Clock;
  near: readonly NearGame[];
  listed: readonly CoverGame[];
};
export type Scene = {
  key: 'deal' | 'price' | 'near' | 'stash';
  ground: ColorToken;
  /** On a light ground the title is wine. */
  light?: boolean;
  /** The second to show when nothing may move. */
  still: number;
  Play: (props: SceneProps) => ReactElement;
};

const OUT_COVER = 112;

/** An offer is agreed, and the two games change hands. */
function Deal({ clock }: SceneProps) {
  return (
    <>
      <Rays clock={clock} />
      <Layer
        clock={clock}
        top={74}
        pose={(t) => {
          'worklet';
          return {
            y: keys(t, [0.8, 1.5, 2.4, 3.1], [0, -118, -118, 22]),
            scale: keys(t, [0.8, 1.5, 2.4, 3.1], [1, 1.3, 1.3, 0.86]),
          };
        }}
      >
        <Phone
          clock={clock}
          shot={shots().offer}
          yaw={-14}
          dim={(t) => {
            'worklet';
            return keys(t, [2.4, 3.1], [0, 0.5]);
          }}
        >
          <Tap clock={clock} at={1.7} x={0} y={330} />
        </Phone>
      </Layer>
      <Crossing clock={clock} game={GIVEN} side={-1} />
      <Crossing clock={clock} game={GOT} side={1} />
      <Layer
        clock={clock}
        top={164}
        pose={(t) => {
          'worklet';
          return {
            scale: keys(t, [4.05, 4.5], [0, 1], pop),
            rotate: keys(t, [4.05, 4.5], [-200, 0], out),
          };
        }}
      >
        <Sign name="swap" size={92} />
      </Layer>
      <Confetti clock={clock} top={204} at={4.15} />
      {/* The title stays readable over the phone as it comes near. */}
      <Image
        source={require('../../../../assets/images/home/fade.png') as number}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 96 }}
        contentFit="fill"
        tintColor={colors.header}
        accessible={false}
      />
    </>
  );
}

/** One of the two games: out of the phone to the other's side, and over to its own. */
function Crossing({ clock, game, side }: { clock: Clock; game: CoverGame; side: 1 | -1 }) {
  return (
    <Layer
      clock={clock}
      top={124}
      pose={(t) => {
        'worklet';
        const at = [2.35, 3.2, 3.5, 3.85, 4.25];
        return {
          x: keys(t, at, [-46 * side, -118 * side, -118 * side, 0, 118 * side]),
          y: keys(t, at, [110, 0, 0, 39 * side - 5, 0]),
          rotate: keys(t, at, [0, -7 * side, -7 * side, 90 * side, 367 * side]),
          scale: keys(t, at, [0.3, 1, 1, 1 - 0.2 * side, 1]),
          opacity: keys(t, [2.35, 2.55], [0, 1]),
        };
      }}
    >
      <GameCover game={game} width={OUT_COVER} />
    </Layer>
  );
}

/** A price is put on a game. */
function Price({ clock }: SceneProps) {
  return (
    <>
      <Layer
        clock={clock}
        top={74}
        pose={(t) => {
          'worklet';
          return {
            x: keys(t, [1, 2.25], [0, -44]),
            y: keys(t, [1, 2.25], [0, 6]),
            scale: keys(t, [1, 2.25], [1, 1.06]),
          };
        }}
      >
        <Phone clock={clock} shot={shots().game} yaw={18} />
      </Layer>
      {Array.from({ length: 14 }, (_, i) => (
        <Coin key={i} clock={clock} i={i} />
      ))}
      <Layer
        clock={clock}
        top={176}
        origin="14% 30%"
        pose={(t) => {
          'worklet';
          return {
            x: 62,
            y: keys(t, [1.1, 1.65], [-260, 0], out),
            // The tag itself already hangs a little askew.
            rotate: keys(t, [1.1, 1.67, 2.15, 2.6, 3.1, 3.7], [56, 32, -20, 12, -8, -2]),
            opacity: keys(t, [1.1, 1.4], [0, 1]),
          };
        }}
      >
        <PriceTag price={formatPrice(150_00, currentLanguage())} width={228} />
      </Layer>
    </>
  );
}

function Coin({ clock, i }: { clock: Clock; i: number }) {
  const at = 1.5 + i * 0.11;
  const x = ((i * 53) % 360) - 180;
  const size = 0.6 + (i % 4) * 0.16;
  return (
    <Layer
      clock={clock}
      top={430}
      pose={(t) => {
        'worklet';
        const p = keys(t, [at, at + 1.7], [0, 1], (q) => {
          'worklet';
          return q;
        });
        return {
          x: x * p,
          // Thrown up, and down again.
          y: -1320 * p * (1 - p) + 60 * p,
          rotateY: p * 1080,
          scale: size,
          opacity: p > 0 && p < 1 ? 1 : 0,
        };
      }}
    >
      <View className="h-11 w-11 items-center justify-center rounded-full border-4 border-stage-coin bg-primary">
        <RNText
          className="font-display text-header"
          style={{ fontSize: 28, lineHeight: 32 }}
          allowFontScaling={false}
        >
          {SHEKEL}
        </RNText>
      </View>
    </Layer>
  );
}
const SHEKEL = '₪';

const PINS = [
  { x: -117, y: 90 },
  { x: 125, y: 74 },
  { x: -137, y: 232 },
  { x: 137, y: 216 },
] as const;
export const PINNED = PINS.length;
const PIN = 62;

/** Games listed around the viewer: real ones, so this plays only where there are. */
function Near({ clock, near }: SceneProps) {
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
        pose={() => {
          'worklet';
          return {};
        }}
      >
        <Phone clock={clock} shot={shots().near} yaw={-10} scroll={274} />
      </Layer>
      {PINS.map(({ x, y }, i) => {
        const game = near[i];
        const at = 0.9 + i * 0.35;
        return game ? (
          <Layer
            key={game.key}
            clock={clock}
            top={y}
            pose={(t) => {
              'worklet';
              const in_ = keys(t, [at, at + 0.5], [0, 1], pop);
              return {
                x,
                y: 50 * (1 - in_) + Math.sin((t - at) * 1.6) * 4,
                scale: in_,
                opacity: keys(t, [at, at + 0.15], [0, 1]),
              };
            }}
          >
            <GameCover game={game} width={PIN} />
            <View className="-mx-1 -mt-3 rounded-[10px] bg-on-notice">
              <Text
                className="text-center font-display text-[19px] leading-[24px] text-notice"
                numberOfLines={1}
                allowFontScaling={false}
              >
                {game.distance}
              </Text>
            </View>
          </Layer>
        ) : null;
      })}
    </>
  );
}

const CHEST = 230;
const DROP = 84;
const DROPS = [
  { x: -150, turn: -16 },
  { x: 140, turn: 14 },
  { x: -110, turn: 10 },
  { x: 150, turn: -12 },
  { x: -20, turn: 6 },
] as const;
export const DROPPED = DROPS.length;
const DROP_EVERY = 0.42;
const DROP_S = 1.05;

/** Games fall into the chest, and it shuts. */
function Stash({ clock, listed }: SceneProps) {
  const open = useDerivedValue(() => keys(clock.get(), [0.15, 0.7, 3.75, 4.1], [0, 1, 1, 0]));
  const games = listed.length < DROPS.length ? WELL_KNOWN : listed;
  return (
    <>
      <Rays clock={clock} />
      <Layer
        clock={clock}
        top={66}
        pose={() => {
          'worklet';
          return {};
        }}
      >
        <Phone clock={clock} shot={shots().stash} yaw={14} />
      </Layer>
      <Layer
        clock={clock}
        top={STAGE_FLOOR - CHEST}
        origin="50% 100%"
        pose={(t) => {
          'worklet';
          // A bump as each lands.
          const since = (t - 0.7 - DROP_S + 0.12) / DROP_EVERY;
          const p = since > 0 && since < DROPS.length ? since % 1 : 1;
          const bump = Math.sin(Math.PI * Math.min(1, p * 1.6)) * 0.06;
          return { scaleX: 1 + bump, scaleY: 1 - bump };
        }}
      >
        <View style={{ width: CHEST, height: CHEST }}>
          <GoldChest size={CHEST} open={open}>
            {DROPS.map(({ x, turn }, i) => {
              const game = games[i];
              const at = 0.7 + i * DROP_EVERY;
              return game ? (
                <Layer
                  key={game.key}
                  clock={clock}
                  top={110 - (STAGE_FLOOR - CHEST)}
                  pose={(t) => {
                    'worklet';
                    const half = at + DROP_S * 0.5;
                    const end = at + DROP_S;
                    return {
                      x: keys(t, [at, half, end], [x * 1.3, x * 0.6, 0]),
                      y:
                        t < half
                          ? keys(t, [at, half], [-60, 0], out)
                          : keys(t, [half, end], [0, 190], fall),
                      rotate: keys(t, [at, half, end], [turn * 4, turn, 0]),
                      scale: keys(t, [at, half, end], [1.5, 1, 0.5]),
                      opacity: t >= end ? 0 : keys(t, [at, at + 0.25], [0, 1]),
                    };
                  }}
                >
                  <View style={{ height: coverHeight(DROP) }}>
                    <GameCover game={game} width={DROP} />
                  </View>
                </Layer>
              ) : null;
            })}
          </GoldChest>
        </View>
      </Layer>
    </>
  );
}
/** The chest's foot is a little under the stage's edge. */
const STAGE_FLOOR = 454;

export const SCENES: readonly Scene[] = [
  { key: 'deal', ground: 'header', still: 5.3, Play: Deal },
  { key: 'price', ground: 'stage-money', still: 4, Play: Price },
  { key: 'near', ground: 'stage-map', light: true, still: 3, Play: Near },
  { key: 'stash', ground: 'on-notice', still: 1.5, Play: Stash },
];
