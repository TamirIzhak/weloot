import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { CoverCard } from '@/features/home/cards';
import { ListingTile, type ListingTileData } from '@/features/listings/grid/ListingTile';
import { setPerfect } from '@/features/matches/perfect';
import { WantButton } from '@/features/wantlist/WantButton';

// Development only: every sign a card can have, in every size, to see that each keeps its place. Made-up games, never
// shown to users (PRD §1.2).
const BASE: ListingTileData = {
  id: 'plain',
  igdbGameId: 1,
  gameTitle: 'Zelda: Tears of the Kingdom',
  platform: 'ps4',
  coverImageId: 'co4jni',
  hasPhotos: false,
  condition: 'good',
  isForTrade: false,
  isForSale: true,
  askingPriceAgorot: 125000,
  areaName: 'Tel Aviv - Yafo',
  distanceKm: 12,
};
const PHOTOS = { hasPhotos: true, photoPaths: ['a', 'b', 'c', 'd'] };
const EVERY_CARD: ListingTileData[] = [
  BASE,
  { ...BASE, id: 'new', justListed: true, isForTrade: true },
  { ...BASE, id: 'perfect', isForTrade: true, isForSale: false },
  {
    ...BASE,
    ...PHOTOS,
    id: 'perfect-all',
    justListed: true,
    isForTrade: true,
    worksOn: 'xbox_series',
    copies: 12,
    wantsYours: 'God of War Ragnarök',
  },
  { ...BASE, ...PHOTOS, id: 'copies', copies: 12, worksOn: 'switch2' },
  {
    ...BASE,
    ...PHOTOS,
    id: 'new-photos',
    justListed: true,
    worksOn: 'ps5',
    platform: 'xbox_series',
  },
];
const PERFECT = EVERY_CARD.filter(({ id }) => id.startsWith('perfect')).map(({ id }) => id);

export default function DevCards() {
  const { t } = useTranslation();
  useEffect(() => setPerfect(PERFECT), []);
  const button = (item: ListingTileData) => (
    <WantButton wanted={item.id !== 'plain'} title={item.gameTitle} onPress={() => undefined} />
  );
  return (
    <ScrollView className="flex-1 bg-bg" contentContainerClassName="gap-6 p-4">
      <Stack.Screen options={{ title: t('listings.grid.devTitle'), headerShown: true }} />
      {([2, 3, 1] as const).map((density) => (
        <View key={density} className="flex-row flex-wrap gap-3">
          {EVERY_CARD.map((item) => (
            <ListingTile
              key={item.id}
              item={item}
              density={density}
              width={density === 1 ? 358 : density === 2 ? 173 : 111}
              accessory={button(item)}
            />
          ))}
        </View>
      ))}
      <View className="flex-row flex-wrap gap-3">
        {EVERY_CARD.map((item) => (
          <CoverCard
            key={item.id}
            item={item}
            onPress={() => undefined}
            wantButton={button(item)}
          />
        ))}
      </View>
    </ScrollView>
  );
}
