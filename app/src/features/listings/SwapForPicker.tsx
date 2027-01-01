import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch, View } from 'react-native';

import {
  MAX_SWAP_FOR,
  wantKey,
  type GameRecord,
  type PlatformKey,
  type SwapWish,
} from '@weloot/shared';

import { Text } from '@/components';
import { AddGameCard, GameCoverRow } from '@/features/catalog/GameCovers';
import { GameSearchModal } from '@/features/catalog/GameSearchModal';
import { useWantlist } from '@/features/wantlist/wantlistApi';
import { colors } from '@/theme/tokens';

const keyOf = (wish: SwapWish) => wantKey(wish.igdbGameId, wish.platform);

/** The console to want a game on: the same as the game given, when it's out on it; otherwise its only one, or any. */
export function wishFor(game: GameRecord, platform: PlatformKey): SwapWish {
  const only = game.platforms.length === 1 ? game.platforms[0] : undefined;
  const on = game.platforms.includes(platform) ? platform : only;
  return {
    igdbGameId: Number(game.objectID),
    gameTitle: game.title,
    ...(on ? { platform: on } : {}),
  };
}

/**
 * Add flow (#173): the games the owner would swap for, from Wanted or by search, and whether other offers are
 * welcome too. With no game chosen the listing is simply open to offers.
 */
export function SwapForPicker({
  uid,
  igdbGameId,
  platform,
  chosen,
  onChange,
  openToOffers,
  onOpenToOffers,
}: {
  uid: string;
  /** The game being listed: nobody swaps a game for itself. */
  igdbGameId: number;
  platform: PlatformKey;
  chosen: readonly SwapWish[];
  onChange: (wishes: SwapWish[]) => void;
  openToOffers: boolean;
  onOpenToOffers: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const wanted = useWantlist(uid);
  const [searching, setSearching] = useState(false);
  const chosenKeys = new Set(chosen.map(keyOf));
  const inWanted: SwapWish[] =
    wanted.status === 'ready'
      ? wanted.items
          .filter((item) => item.igdbGameId !== igdbGameId)
          .map(({ igdbGameId: id, platform: on, gameTitle }) => ({
            igdbGameId: id,
            gameTitle,
            ...(on ? { platform: on } : {}),
          }))
      : [];
  const wantedKeys = new Set(inWanted.map(keyOf));
  const choices = [...chosen.filter((wish) => !wantedKeys.has(keyOf(wish))), ...inWanted];
  const full = chosen.length >= MAX_SWAP_FOR;

  const toggle = (wish: SwapWish) => {
    if (chosenKeys.has(keyOf(wish))) onChange(chosen.filter((c) => keyOf(c) !== keyOf(wish)));
    else if (!full) onChange([...chosen, wish]);
  };

  return (
    <View className="gap-3">
      <View className="gap-0.5">
        <Text variant="label" tone="secondary">
          {t('listings.swapFor.ask')}
        </Text>
        <Text variant="caption" tone="muted">
          {t('listings.swapFor.hint', { max: MAX_SWAP_FOR })}
        </Text>
      </View>
      <GameCoverRow
        games={choices.map((wish) => ({ key: keyOf(wish), ...wish }))}
        selected={chosenKeys}
        onToggle={(key) => {
          const wish = choices.find((choice) => keyOf(choice) === key);
          if (wish) toggle(wish);
        }}
        {...(full
          ? {}
          : {
              first: (
                <AddGameCard
                  label={t('listings.swapFor.search')}
                  onPress={() => setSearching(true)}
                  testID="swap-for-search"
                />
              ),
            })}
        testID="swap-for"
      />
      {chosen.length > 0 ? (
        <View className="flex-row items-center justify-between gap-3">
          <Text className="flex-1">{t('listings.swapFor.alsoOpen')}</Text>
          <Switch
            value={openToOffers}
            onValueChange={onOpenToOffers}
            trackColor={{ true: colors.primary, false: colors.border }}
            thumbColor={colors['text-primary']}
            accessibilityLabel={t('listings.swapFor.alsoOpen')}
            testID="open-to-offers"
          />
        </View>
      ) : (
        <Text variant="caption" tone="secondary" testID="swap-for-none">
          {t('listings.swapFor.none')}
        </Text>
      )}
      <GameSearchModal
        visible={searching}
        title={t('listings.swapFor.ask')}
        onSelect={(game) => {
          const wish = wishFor(game, platform);
          if (wish.igdbGameId !== igdbGameId && !chosenKeys.has(keyOf(wish)))
            onChange([...chosen, wish]);
          setSearching(false);
        }}
        onClose={() => setSearching(false)}
        testID="swap-for"
      />
    </View>
  );
}
