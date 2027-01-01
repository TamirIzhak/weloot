import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { GameRecord, PlatformKey } from '@weloot/shared';

import { PLATFORMS } from '@weloot/shared';

import { Button, Text, useKeyboardSpace } from '@/components';
import { GameCover, type CoverGame } from '@/features/catalog/GameCovers';
import { GameSearch } from '@/features/catalog/GameSearch';
import { isolate } from '@/i18n';

export type PickedGame = {
  igdbGameId: number;
  gameTitle: string;
  platform: PlatformKey;
  coverImageId?: string | undefined;
};

const COLUMNS = 4;
const GAP = 10;
const SHOWN = 12;
/** The page's sides, and the sheet's own edge. */
const SIDES = 2 * (16 + 3);

/** Any game, by its cover: the listed ones a tap away, the rest by name. Of several consoles, which one comes next. */
export function GamePickSheet({
  title,
  games,
  onPick,
  onClose,
}: {
  title: string;
  games: readonly PickedGame[];
  onPick: (game: PickedGame) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardSpace();
  const { width } = useWindowDimensions();
  const [found, setFound] = useState<GameRecord | null>(null);
  const cover = Math.floor((width - SIDES - GAP * (COLUMNS - 1)) / COLUMNS);
  const pickedFrom = (game: GameRecord, platform: PlatformKey): PickedGame => ({
    igdbGameId: Number(game.objectID),
    gameTitle: game.title,
    platform,
    coverImageId: game.coverImageId,
  });
  const select = (game: GameRecord) => {
    const [only, ...more] = game.platforms;
    if (only && more.length === 0) onPick(pickedFrom(game, only));
    else setFound(game);
  };
  const grid = (list: readonly PickedGame[]) => (
    <View className="flex-row flex-wrap" style={{ gap: GAP }}>
      {list.map((game) => {
        const key = `${game.igdbGameId}_${game.platform}`;
        const shown: CoverGame = { ...game, key };
        return (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityLabel={`${game.gameTitle}, ${PLATFORMS[game.platform].label}`}
            onPress={() => onPick(game)}
            className="active:opacity-80"
            testID={`pick-${key}`}
          >
            <GameCover game={shown} width={cover} />
          </Pressable>
        );
      })}
    </View>
  );
  return (
    <Modal
      visible
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => (found ? setFound(null) : onClose())}
    >
      <View className="flex-1 justify-end bg-black/60" style={{ paddingBottom: keyboard }}>
        <Pressable
          className="min-h-16 flex-1"
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={onClose}
          testID="pick-backdrop"
        />
        <View
          className="shrink rounded-t-3xl border-x-[3px] border-t-[3px] border-border bg-surface pt-5"
          testID="pick-sheet"
        >
          <ScrollView
            className="shrink grow-0"
            keyboardShouldPersistTaps="handled"
            contentContainerClassName="gap-4 px-4"
            contentContainerStyle={{ paddingBottom: Math.max(16, insets.bottom + 8) }}
          >
            <Text variant="heading" className="text-center">
              {found ? isolate(found.title) : title}
            </Text>
            {found ? (
              <>
                {grid(found.platforms.map((platform) => pickedFrom(found, platform)))}
                <Button variant="ghost" label={t('common.back')} onPress={() => setFound(null)} />
              </>
            ) : (
              <GameSearch
                onSelect={select}
                {...(games.length > 0 ? { idle: () => grid(games.slice(0, SHOWN)) } : {})}
                testID="pick-search"
              />
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
