import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useState, type ReactElement } from 'react';
import { FlatList, Pressable, View } from 'react-native';

import { PLATFORMS, type PlatformKey } from '@weloot/shared';

import { CaseStrip, cn, Text } from '@/components';
import { useCovers } from '@/features/wantlist/useCovers';
import { isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

import { coverUrl } from './igdbImages';

/** A game to show: by its cover everywhere, never by its name alone (owner, 2027-01-01). */
export type CoverGame = {
  key: string;
  /** Unknown: shown by its name. */
  igdbGameId?: number | undefined;
  gameTitle: string;
  platform?: PlatformKey | undefined;
  /** Looked up when it isn't known here. */
  coverImageId?: string | undefined;
};

const nameOf = ({ gameTitle, platform }: CoverGame) =>
  platform ? `${gameTitle}, ${PLATFORMS[platform].label}` : gameTitle;

/** Narrower than this, a console's name can't be read. */
const READABLE = 60;
const STRIP = 22;

/** The same with and without a console, so covers side by side line up. */
export const coverHeight = (width: number) =>
  Math.round((width * 4) / 3) + (width >= READABLE ? STRIP : 0);

/** A game's case: its console across the top, its cover, and without one its name. */
export function GameCover({
  game,
  width,
  selected = false,
  framed = false,
}: {
  game: CoverGame;
  width: number;
  selected?: boolean;
  /** In gold, without the tick. */
  framed?: boolean;
}) {
  const { coverImageId, igdbGameId, platform, gameTitle } = game;
  const known = useCovers(coverImageId === undefined && igdbGameId ? [igdbGameId] : []);
  const cover = coverImageId ?? (igdbGameId ? known[igdbGameId] : undefined);
  return (
    <View
      className={cn(
        'overflow-hidden rounded-[12px] border-[3px] bg-surface-raised',
        selected || framed ? 'border-primary' : 'border-border',
      )}
      style={{ width, height: coverHeight(width) }}
    >
      {platform && width >= READABLE ? <CaseStrip label={PLATFORMS[platform].label} /> : null}
      {cover ? (
        <Image
          source={coverUrl(cover, 'cover_big')}
          style={{ width: '100%', flex: 1 }}
          contentFit="cover"
        />
      ) : (
        <View className="flex-1 items-center justify-center p-1">
          <Text variant="caption" className="text-center" numberOfLines={4}>
            {isolate(gameTitle)}
          </Text>
        </View>
      )}
      {selected ? (
        <View className="absolute bottom-1 end-1 rounded-chip bg-primary p-0.5">
          <Ionicons name="checkmark" size={16} color={colors['on-primary']} />
        </View>
      ) : null}
    </View>
  );
}

/** A cover in a row to choose from: three fit, and the edge of the fourth says there are more. */
const CARD = 98;
const GAP = 12;

/**
 * Games side by side to choose from: a tap chooses one or leaves it out. What was chosen when it opened comes first.
 * Only the ones in view are drawn and looked up, so a big collection is no trouble.
 */
export function GameCoverRow({
  games,
  selected,
  onToggle,
  first,
  testID,
}: {
  games: readonly CoverGame[];
  selected?: ReadonlySet<string>;
  onToggle: (key: string) => void;
  /** Before the first game, to add another: never at the end of a long row. */
  first?: ReactElement;
  testID: string;
}) {
  const [chosen] = useState(selected);
  const ordered = chosen
    ? [...games.filter((g) => chosen.has(g.key)), ...games.filter((g) => !chosen.has(g.key))]
    : games;
  return (
    <FlatList
      horizontal
      data={ordered}
      extraData={selected}
      keyExtractor={(game) => game.key}
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ gap: GAP }}
      initialNumToRender={5}
      windowSize={5}
      ListHeaderComponent={first}
      renderItem={({ item }) => {
        const on = selected?.has(item.key) ?? false;
        return (
          <Pressable
            accessibilityRole={selected ? 'checkbox' : 'button'}
            {...(selected ? { accessibilityState: { checked: on } } : {})}
            accessibilityLabel={nameOf(item)}
            onPress={() => onToggle(item.key)}
            style={{ width: CARD }}
            className="gap-1 active:opacity-80"
            testID={`${testID}-${item.key}`}
          >
            <GameCover game={item} width={CARD} selected={on} />
            <Text variant="caption" numberOfLines={1}>
              {isolate(item.gameTitle)}
            </Text>
          </Pressable>
        );
      }}
      testID={testID}
    />
  );
}

/** The card that adds a game to a row. */
export function AddGameCard({
  label,
  onPress,
  testID,
}: {
  label: string;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{ width: CARD, height: coverHeight(CARD) }}
      className="items-center justify-center gap-1 rounded-[12px] border-[3px] border-dashed border-border active:opacity-80"
      testID={testID}
    >
      <Ionicons name="add" size={28} color={colors.accent} />
      <Text variant="caption" tone="accent" className="text-center font-medium">
        {label}
      </Text>
    </Pressable>
  );
}

/** A few games to look at, wrapping onto the next line. */
export function GameCoverList({
  games,
  width = 72,
}: {
  games: readonly CoverGame[];
  width?: number;
}) {
  return (
    <View className="flex-row flex-wrap gap-2.5">
      {games.map((game) => (
        <View key={game.key} accessible accessibilityLabel={nameOf(game)}>
          <GameCover game={game} width={width} />
        </View>
      ))}
    </View>
  );
}
