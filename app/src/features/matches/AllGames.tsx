import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PLATFORM_KEYS, PLATFORMS, type PlatformKey } from '@weloot/shared';

import { Chip, Sign, Text } from '@/components';
import { GameCover, type CoverGame } from '@/features/catalog/GameCovers';
import { isCalled, StashSearch } from '@/features/stash/StashSearch';
import { colors } from '@/theme/tokens';

const COLUMNS = 4;
const GAP = 10;
const SIDE = 14;
/** Fewer are found by looking. */
const SEARCH_FROM = 13;

type Choice = CoverGame & { perfect: boolean };

/** All games of one side of the trade window, to jump to one. */
export function AllGames({
  open,
  onClose,
  ...rest
}: {
  open: boolean;
  title: string;
  games: readonly Choice[];
  chosen: string;
  onChoose: (key: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal
      visible={open}
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      {open ? <Games onClose={onClose} {...rest} /> : null}
    </Modal>
  );
}

function Games({
  title,
  games,
  chosen,
  onChoose,
  onClose,
}: {
  title: string;
  games: readonly Choice[];
  chosen: string;
  onChoose: (key: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const [platform, setPlatform] = useState<PlatformKey | null>(null);
  const cover = Math.floor((width - SIDE * 2 - GAP * (COLUMNS - 1)) / COLUMNS);
  const consoles = PLATFORM_KEYS.filter((key) => games.some((game) => game.platform === key));
  const shown = games.filter(
    (game) => isCalled(game.gameTitle, query) && (!platform || game.platform === platform),
  );
  return (
    <View className="flex-1 bg-bg">
      <View
        className="flex-row items-center gap-2 bg-header px-3 pb-3"
        style={{ paddingTop: insets.top + 8 }}
      >
        <Text variant="heading" className="flex-1 px-1">
          {title}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={onClose}
          className="h-12 w-12 items-center justify-center"
          testID="all-close"
        >
          <Ionicons name="close" size={26} color={colors['text-primary']} />
        </Pressable>
      </View>
      {games.length >= SEARCH_FROM ? (
        <View className="gap-3 px-3.5 pt-3">
          <StashSearch count={games.length} query={query} onQuery={setQuery} testID="all-search" />
          {consoles.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerClassName="gap-2"
            >
              {consoles.map((key) => (
                <Chip
                  key={key}
                  label={PLATFORMS[key].label}
                  selected={platform === key}
                  onPress={() => setPlatform(platform === key ? null : key)}
                  testID={`all-console-${key}`}
                />
              ))}
            </ScrollView>
          ) : null}
        </View>
      ) : null}
      <FlatList
        data={shown}
        keyExtractor={(game) => game.key}
        numColumns={COLUMNS}
        keyboardShouldPersistTaps="handled"
        columnWrapperStyle={{ gap: GAP }}
        contentContainerStyle={{
          gap: 12,
          padding: SIDE,
          paddingBottom: insets.bottom + 24,
        }}
        ListEmptyComponent={<Text tone="secondary">{t('stash.notFound')}</Text>}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              item.platform
                ? `${item.gameTitle}, ${PLATFORMS[item.platform].label}`
                : item.gameTitle
            }
            accessibilityState={{ selected: item.key === chosen }}
            onPress={() => onChoose(item.key)}
            className="active:opacity-80"
            testID={`all-${item.key}`}
          >
            <GameCover game={item} width={cover} framed={item.key === chosen} />
            {item.perfect ? (
              <View className="absolute -bottom-1.5 -start-1">
                <Sign name="swap" size={30} />
              </View>
            ) : null}
          </Pressable>
        )}
        testID="all-games"
      />
    </View>
  );
}
