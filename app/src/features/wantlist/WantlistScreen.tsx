import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Switch, View } from 'react-native';

import { MAX_WANTLIST_ITEMS, PLATFORMS, PLAYS_OLDER } from '@weloot/shared';

import {
  Button,
  Card,
  Chip,
  ConsoleName,
  EmptyState,
  ErrorState,
  GameIcon,
  Text,
  useToast,
} from '@/components';
import { PickGame } from '@/features/catalog/PickGame';
import { coverUrl } from '@/features/catalog/igdbImages';
import { shareDomain, shareWantlist } from '@/features/share/share';
import { formatNumber, currentLanguage, isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

import { CopiesLine } from './CopiesLine';
import { useCovers } from './useCovers';
import { useWantedCopies } from './useWantedCopies';
import { useWantToggle } from './useWantToggle';
import { WantButton } from './WantButton';
import { removeWant, setExactConsole, useWantlist } from './wantlistApi';

/**
 * The stash → Wanted (PRD W3, #20): the games the user is looking for, newest first. Matches (#21) and alerts
 * (#49) work from this list. Games are added here, from search results and from game pages.
 */
export function WantlistScreen({ uid }: { uid: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const state = useWantlist(uid);
  const want = useWantToggle();
  const [searching, setSearching] = useState(false);
  const covers = useCovers(
    state.status === 'ready' ? state.items.map((item) => item.igdbGameId) : [],
  );
  const { near, copies } = useWantedCopies(state.status === 'ready' ? state.items : []);

  if (state.status === 'loading') return <ActivityIndicator color={colors.primary} />;
  if (state.status === 'error') return <ErrorState title={t('wantlist.loadFailed')} />;
  const adder = (
    <PickGame
      visible={searching}
      title={t('wantlist.which')}
      orAny
      onPick={(game, platform) => {
        const igdbGameId = Number(game.objectID);
        if (want.isWanted(igdbGameId, platform))
          toast.show(t('wantlist.already', { title: game.title }));
        else
          want.toggle({
            igdbGameId,
            gameTitle: game.title,
            coverImageId: game.coverImageId,
            ...(platform ? { platform } : {}),
          });
      }}
      onClose={() => setSearching(false)}
      testID="want-new"
    />
  );
  if (state.items.length === 0) {
    return (
      <>
        <EmptyState
          title={t('wantlist.emptyTitle')}
          body={t('wantlist.emptyBody')}
          primaryAction={{ label: t('library.add'), onPress: () => setSearching(true) }}
          secondaryAction={{
            label: t('wantlist.findGames'),
            onPress: () => router.push('/search'),
          }}
          testID="wantlist-empty"
        />
        {adder}
      </>
    );
  }
  return (
    <View className="gap-3" testID="wantlist">
      <Button
        variant="secondary"
        label={t('library.add')}
        onPress={() => setSearching(true)}
        testID="want-add"
      />
      <Text variant="caption" tone="muted">
        {t('wantlist.count', {
          count: formatNumber(state.items.length, currentLanguage()),
          max: formatNumber(MAX_WANTLIST_ITEMS, currentLanguage()),
        })}
      </Text>
      {state.items.map((item) => {
        const cover = covers[item.igdbGameId];
        return (
          <Card key={item.id} className="gap-2 p-3" testID={`want-item-${item.id}`}>
            <View className="flex-row items-center gap-3">
              <View className="h-[88px] w-16 items-center justify-center overflow-hidden rounded-[10px] bg-surface-raised">
                {cover ? (
                  <Image
                    source={coverUrl(cover, 'cover_big')}
                    style={{ width: '100%', height: '100%' }}
                    contentFit="cover"
                    testID={`want-cover-${item.id}`}
                  />
                ) : (
                  <GameIcon name="disc" size={26} color={colors['text-muted']} />
                )}
              </View>
              <View className="flex-1 gap-1.5">
                <Text className="font-medium" numberOfLines={2}>
                  {item.gameTitle}
                </Text>
                {item.platform ? (
                  <ConsoleName label={PLATFORMS[item.platform].label} />
                ) : (
                  <Chip label={t('wantlist.anyConsole')} />
                )}
                {copies ? (
                  <CopiesLine want={item} copies={copies.get(item.id)} near={near} />
                ) : null}
              </View>
              <View className="self-start">
                <WantButton
                  wanted
                  title={item.gameTitle}
                  onPress={() =>
                    removeWant(uid, item.id).catch(() =>
                      toast.show(t('wantlist.errors.saveFailed'), 'error'),
                    )
                  }
                  testID={`want-remove-${item.id}`}
                />
              </View>
            </View>
            {item.platform && PLAYS_OLDER[item.platform] ? (
              <View className="flex-row items-center justify-between gap-3">
                <Text variant="caption" tone="secondary" className="flex-1">
                  {t('wantlist.exact', { console: isolate(PLATFORMS[item.platform].label) })}
                </Text>
                <Switch
                  value={item.exactConsole === true}
                  onValueChange={(exact) => {
                    setExactConsole(uid, item.id, exact).catch(() =>
                      toast.show(t('wantlist.errors.saveFailed'), 'error'),
                    );
                  }}
                  trackColor={{ true: colors.primary, false: colors.border }}
                  thumbColor={colors['text-primary']}
                  accessibilityLabel={t('wantlist.exact', {
                    console: PLATFORMS[item.platform].label,
                  })}
                  testID={`want-exact-${item.id}`}
                />
              </View>
            ) : null}
          </Card>
        );
      })}
      <Button
        variant="secondary"
        label={t('share.wantlist')}
        onPress={() =>
          void shareWantlist(
            t('share.wantlistText', {
              games: state.items
                .map((item) =>
                  item.platform
                    ? `${item.gameTitle} (${PLATFORMS[item.platform].label})`
                    : item.gameTitle,
                )
                .join(', '),
              link: `https://${shareDomain()}`,
            }),
          )
        }
        testID="wantlist-share"
      />
      {adder}
    </View>
  );
}
