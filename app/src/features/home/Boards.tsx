import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { BoardGame, CountedGame } from '@weloot/shared';

import { cn, Sign, Text, WantedIcon } from '@/components';
import { coverHeight, GameCover } from '@/features/catalog/GameCovers';
import { useWantToggle } from '@/features/wantlist/useWantToggle';
import { currentLanguage, formatNumber } from '@/i18n';
import { colors } from '@/theme/tokens';

import { EDGE, Part } from './tiles';
import { useSeen } from './useSeen';

type Game = Pick<BoardGame, 'igdbGameId' | 'title'>;

/** The strip only for a game of one console: of several, the board isn't about any. */
const coverOf = ({ igdbGameId, title, platforms, coverImageId }: BoardGame) => ({
  key: String(igdbGameId),
  igdbGameId,
  gameTitle: title,
  coverImageId,
  ...(platforms.length === 1 ? { platform: platforms[0] } : {}),
});

const TALLEST = 150;
const SHORTEST = 46;
const COLUMN_GAP = 8;
const BAR_INSET = 5;
/** The cover stands on its bar. */
const ON_BAR = 8;

/** The games with the highest counts, each standing on a bar as high as its count; the first in gold. */
export function Bars({
  kind,
  games,
  scrollY,
  onPress,
}: {
  kind: 'swapped' | 'wanted';
  games: readonly CountedGame[];
  scrollY: SharedValue<number>;
  onPress: (game: Game) => void;
}) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const { seen, onLayout } = useSeen(scrollY);
  const calm = useReducedMotion();
  const most = games[0]?.count ?? 0;
  if (most === 0) return null;
  const column = Math.floor((width - EDGE * 2 - COLUMN_GAP * (games.length - 1)) / games.length);
  return (
    <Part title={t(`home.boards.${kind}`)} onLayout={onLayout} testID={`home-${kind}`}>
      <View className="mx-4 flex-row items-end justify-between border-b-4 border-border">
        {games.map((game, i) => (
          <Pressable
            key={game.igdbGameId}
            accessibilityRole="button"
            accessibilityLabel={`${game.title}, ${t(`home.boards.${kind}Count`, { n: formatNumber(game.count, currentLanguage()) })}`}
            onPress={() => onPress(game)}
            className="items-center active:opacity-80"
            style={{ width: column }}
            testID={`home-${kind}-${game.igdbGameId}`}
          >
            <View className="z-10">
              <GameCover game={coverOf(game)} width={Math.min(column, 110)} />
            </View>
            <Bar
              height={Math.max(SHORTEST, Math.round((game.count / most) * TALLEST))}
              width={Math.min(column, 110) - BAR_INSET * 2}
              delay={i * 80}
              up={seen || calm}
              calm={calm}
              first={i === 0}
              kind={kind}
              count={game.count}
            />
          </Pressable>
        ))}
      </View>
    </Part>
  );
}

function Bar({
  height,
  width,
  delay,
  up,
  calm,
  first,
  kind,
  count,
}: {
  height: number;
  width: number;
  delay: number;
  up: boolean;
  calm: boolean;
  first: boolean;
  kind: 'swapped' | 'wanted';
  count: number;
}) {
  const grown = useSharedValue(calm ? 1 : 0);
  useEffect(() => {
    if (up && !calm)
      grown.set(
        withDelay(delay, withTiming(1, { duration: 550, easing: Easing.bezier(0.23, 1, 0.32, 1) })),
      );
  }, [up, calm, delay, grown]);
  // Down inside its place rather than squeezed: the number keeps its shape.
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - grown.get()) * height }],
  }));
  return (
    <View style={{ width, height, marginTop: -ON_BAR, overflow: 'hidden' }}>
      <Animated.View
        style={[
          {
            height,
            alignItems: 'center',
            paddingTop: ON_BAR + 2,
            backgroundColor: first ? colors.primary : colors['stage-coin'],
          },
          style,
        ]}
      >
        <Text className="font-display text-[28px] leading-[30px] text-on-primary">
          {formatNumber(count, currentLanguage())}
        </Text>
        {first && height > 90 ? (
          <View className="mt-1.5 rounded-[10px] bg-on-primary p-1">
            <Sign name={kind === 'swapped' ? 'swap' : 'wanted'} size={30} />
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

const CARD = 166;
const SPREAD = 58;
/** A swipe of this much turns one card. */
const TURN = 40;

/** What just came out, as a hand of cards: a tap or a swipe brings one to the front, and it can go on Wanted. */
export function Fan({
  games,
  onPress,
}: {
  games: readonly BoardGame[];
  onPress: (game: Game) => void;
}) {
  const { t } = useTranslation();
  const calm = useReducedMotion();
  const want = useWantToggle();
  const [chosen, setChosen] = useState(Math.floor(games.length / 2));
  const front = Math.min(chosen, games.length - 1);
  const place = useSharedValue(front);
  const game = games[front];
  if (!game) return null;
  const bring = (i: number) => {
    const to = Math.max(0, Math.min(games.length - 1, i));
    setChosen(to);
    place.set(calm ? to : withSpring(to, { duration: 400, dampingRatio: 0.85 }));
  };
  const swipe = Gesture.Pan()
    .activeOffsetX([-16, 16])
    .failOffsetY([-12, 12])
    .onEnd(({ translationX }) => {
      if (Math.abs(translationX) < TURN / 2) return;
      // The cards lie left to right in both languages, and come along with the finger.
      const cards = Math.max(1, Math.round(Math.abs(translationX) / (TURN * 2)));
      scheduleOnRN(bring, front - Math.sign(translationX) * cards);
    });
  const { igdbGameId, title, coverImageId, platforms } = game;
  const wish =
    want.wishFor(igdbGameId) ??
    platforms.map((platform) => want.wishFor(igdbGameId, platform)).find(Boolean);
  return (
    <Part title={t('home.boards.released')} band="wine" testID="home-released">
      <GestureDetector gesture={swipe}>
        <View style={{ height: coverHeight(CARD) + 24 }}>
          {games.map((item, i) => (
            <Card key={item.igdbGameId} i={i} place={place} depth={-Math.abs(i - front)}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={item.title}
                accessibilityState={{ selected: i === front }}
                onPress={() => (i === front ? onPress(item) : bring(i))}
                testID={`home-released-${item.igdbGameId}`}
              >
                <GameCover game={coverOf(item)} width={CARD} />
              </Pressable>
            </Card>
          ))}
        </View>
      </GestureDetector>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: wish !== undefined }}
        accessibilityLabel={`${t('home.boards.want')}: ${title}`}
        onPress={() =>
          want.toggle({
            igdbGameId,
            gameTitle: title,
            coverImageId,
            ...(wish?.platform ? { platform: wish.platform } : {}),
          })
        }
        className={cn(
          'h-[52px] flex-row items-center justify-center gap-2 self-center rounded-full border-2 bg-header-deep px-6 active:opacity-80',
          wish ? 'border-primary' : 'border-notice/40',
        )}
        testID="home-released-want"
      >
        <WantedIcon filled={wish !== undefined} size={30} />
        <Text variant="subheading" tone={wish ? 'accent' : 'primary'}>
          {t('home.boards.want')}
        </Text>
      </Pressable>
    </Part>
  );
}

function Card({
  i,
  place,
  depth,
  children,
}: {
  i: number;
  place: SharedValue<number>;
  depth: number;
  children: React.ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    const from = i - place.get();
    return {
      transform: [
        { translateX: from * SPREAD },
        { rotate: `${from * 5}deg` },
        { scale: 1 - Math.min(4, Math.abs(from)) * 0.13 },
      ],
    };
  });
  const shade = useAnimatedStyle(() => ({
    opacity: interpolate(Math.abs(i - place.get()), [0, 3], [0, 0.6], 'clamp'),
  }));
  return (
    <View
      style={{
        position: 'absolute',
        top: 10,
        left: 0,
        right: 0,
        alignItems: 'center',
        zIndex: 10 + depth,
      }}
      pointerEvents="box-none"
    >
      <Animated.View style={style}>
        {children}
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              inset: 0,
              borderRadius: 12,
              backgroundColor: colors['on-primary'],
            },
            shade,
          ]}
        />
      </Animated.View>
    </View>
  );
}
