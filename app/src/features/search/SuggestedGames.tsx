import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Chip, Text } from '@/components';

/**
 * Well-known games to search for when there's nothing else to show. Only ideas for a search: they say nothing about
 * what's listed or popular on WeLoot (PRD §1.2, real signals only).
 */
export const SUGGESTED_GAMES = [
  'EA Sports FC 25',
  'God of War Ragnarök',
  'Elden Ring',
  'Mario Kart 8 Deluxe',
  'Grand Theft Auto V',
  'Hogwarts Legacy',
  'Halo Infinite',
  'Super Smash Bros. Ultimate',
] as const;

/** Chips that search for a game, under a title. */
export function GameChips({
  title,
  games,
  onSearch,
  testID,
}: {
  title: string;
  games: readonly string[];
  onSearch: (title: string) => void;
  testID: string;
}) {
  return (
    <View className="gap-2" testID={testID}>
      <Text variant="label" tone="secondary">
        {title}
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {games.map((game) => (
          <Chip
            key={game}
            label={game}
            onPress={() => onSearch(game)}
            testID={`${testID}-${game}`}
          />
        ))}
      </View>
    </View>
  );
}

export function SuggestedGames({ onSearch }: { onSearch: (title: string) => void }) {
  const { t } = useTranslation();
  return (
    <GameChips
      title={t('search.suggested')}
      games={SUGGESTED_GAMES}
      onSearch={onSearch}
      testID="suggested-games"
    />
  );
}
