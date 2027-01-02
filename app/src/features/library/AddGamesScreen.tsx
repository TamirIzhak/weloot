import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { libraryKey, PLATFORMS, type GameRecord, type PlatformKey } from '@weloot/shared';

import { ActionSheet, Button, cn, KeyboardView, Segments, SwipeBetween, Text } from '@/components';
import { GameSearch } from '@/features/catalog/GameSearch';
import { isLive } from '@/features/listings/MyListing';
import { useMyListings } from '@/features/listings/myListings';
import { Popular } from '@/features/listings/SuggestToList';
import { useWantToggle } from '@/features/wantlist/useWantToggle';
import { useWantlist } from '@/features/wantlist/wantlistApi';
import { currentLanguage, formatNumber, isolate } from '@/i18n';

import { useLibrary } from './libraryApi';
import { useOwned } from './useOwned';

export type StashList = 'library' | 'wantlist';
/** In the order they're shown. */
const LISTS = ['library', 'wantlist'] as const;

/** On one of the lists: a game for a console, or for any. */
type Entry = {
  key: string;
  platform: PlatformKey | undefined;
  listed: boolean;
  remove: () => void;
};
type Choice = {
  game: GameRecord;
  choices: { platform: PlatformKey | undefined; go: () => void }[];
};

/**
 * What the plus opens (owner, 2026-12-31, from a mock-up): games into the library or into Wanted, one after another.
 * A second tap takes back. `onDone` gets how many new games are in the library.
 */
export function AddGamesScreen({
  uid,
  start,
  onDone,
}: {
  uid: string;
  start: StashList;
  onDone: (newInLibrary: number) => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [to, setTo] = useState<StashList>(start);
  const [asking, setAsking] = useState<Choice | null>(null);
  const library = useLibrary(uid);
  const mine = useMyListings(uid);
  const wants = useWantlist(uid);
  const want = useWantToggle();
  const owned = useOwned(uid);

  const games = library.status === 'ready' ? library.games : [];
  const live = mine.status === 'ready' ? mine.listings.filter(isLive) : [];
  const wanted = wants.status === 'ready' ? wants.items : [];
  const ready = [library, mine, wants].every((list) => list.status !== 'loading');
  // What was there when the page opened: the rest was added here, less what was taken back.
  const now = { library: games.map((g) => g.id), wantlist: wanted.map((w) => w.id) };
  const [before, setBefore] = useState<typeof now | null>(null);
  if (ready && before === null) setBefore(now);
  const fresh = (list: StashList) =>
    before ? now[list].filter((id) => !before[list].includes(id)).length : 0;
  const added = fresh('library') + fresh('wantlist');

  const entriesOf = (igdbGameId: number, console: PlatformKey | undefined): Entry[] => {
    const here = (platform: PlatformKey | undefined) =>
      console === undefined || platform === undefined || platform === console;
    if (to === 'wantlist')
      return wanted
        .filter((item) => item.igdbGameId === igdbGameId && here(item.platform))
        .map((item) => ({
          key: item.id,
          platform: item.platform,
          listed: false,
          remove: () => want.remove(uid, item),
        }));
    const listed = live.filter((l) => l.igdbGameId === igdbGameId && here(l.platform));
    const listedKeys = listed.map((l) => libraryKey(l.igdbGameId, l.platform));
    return [
      // A listing is taken down from the library, after asking: others see it.
      ...listed.map((l, i) => ({
        key: listedKeys[i] ?? l.id,
        platform: l.platform,
        listed: true,
        remove: () => undefined,
      })),
      ...games
        .filter(
          (g) => g.igdbGameId === igdbGameId && here(g.platform) && !listedKeys.includes(g.id),
        )
        .map((g) => ({
          key: g.id,
          platform: g.platform,
          listed: false,
          remove: () => owned.remove(g),
        })),
    ];
  };

  const add = (game: GameRecord, platform: PlatformKey | undefined) => {
    const igdbGameId = Number(game.objectID);
    const { title: gameTitle, coverImageId } = game;
    if (to === 'wantlist')
      want.toggle({ igdbGameId, gameTitle, coverImageId, ...(platform ? { platform } : {}) });
    else if (platform) owned.add({ igdbGameId, platform, gameTitle, coverImageId });
  };
  const press = (game: GameRecord, console: PlatformKey | undefined, entries: Entry[]) => {
    // The message comes up where the keyboard is.
    Keyboard.dismiss();
    const [entry, ...more] = entries.filter((e) => !e.listed);
    if (entry && more.length === 0) {
      entry.remove();
      return;
    }
    if (entry) {
      const choices = [entry, ...more].map((e) => ({ platform: e.platform, go: e.remove }));
      setAsking({ game, choices });
      return;
    }
    const only = console ?? (game.platforms.length === 1 ? game.platforms[0] : undefined);
    if (only) {
      add(game, only);
      return;
    }
    const consoles = to === 'wantlist' ? [undefined, ...game.platforms] : game.platforms;
    setAsking({
      game,
      choices: consoles.map((platform) => ({ platform, go: () => add(game, platform) })),
    });
  };

  return (
    <View className="flex-1 bg-bg" testID="add-screen">
      <View className="rounded-b-3xl bg-header px-4 pb-4 pt-1">
        <Segments
          label={t('addGames.title')}
          className="bg-header-deep"
          options={LISTS.map((key) => ({ key, label: t(`addGames.${key}`) }))}
          value={to}
          onChange={setTo}
          testID="add-to"
        />
      </View>
      <KeyboardView>
        <SwipeBetween keys={LISTS} value={to} onChange={setTo}>
          <ScrollView
            className="flex-1"
            keyboardShouldPersistTaps="handled"
            contentContainerClassName="px-4 pb-6 pt-4"
          >
            <GameSearch
              // No keyboard at first: it would cover the games to pick from.
              idle={(search) => <Popular onSearch={search} />}
              action={(game, console) => {
                const entries = entriesOf(Number(game.objectID), console);
                const listed = entries.length > 0 && entries.every((e) => e.listed);
                const on = entries.length > 0;
                // One that's hidden for now has a listing too, but nobody else sees it.
                const seen = live.some(
                  (l) => l.igdbGameId === Number(game.objectID) && l.status !== 'paused',
                );
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t(on ? 'addGames.takeBackGame' : 'addGames.addGame', {
                      title: game.title,
                    })}
                    accessibilityState={{ selected: on, disabled: listed || !ready }}
                    disabled={listed || !ready}
                    onPress={() => press(game, console, entries)}
                    className={cn(
                      'min-h-[44px] min-w-[92px] items-center justify-center rounded-button border-2 px-2 active:opacity-80',
                      listed ? 'border-transparent' : 'border-primary',
                      on && !listed && 'bg-primary',
                    )}
                    testID={`add-${game.objectID}`}
                  >
                    <Text
                      variant="subheading"
                      className={cn(
                        'text-[17px]',
                        on && !listed ? 'text-on-primary' : 'text-accent',
                      )}
                    >
                      {t(
                        listed
                          ? seen
                            ? 'addGames.listed'
                            : 'addGames.inLibrary'
                          : on
                            ? 'addGames.added'
                            : 'addGames.add',
                      )}
                    </Text>
                  </Pressable>
                );
              }}
            />
          </ScrollView>
        </SwipeBetween>
      </KeyboardView>
      <View className="px-4 pt-3" style={{ paddingBottom: Math.max(16, insets.bottom + 8) }}>
        <Button
          size="lg"
          fullWidth
          label={
            added > 0
              ? t('addGames.doneCount', { n: formatNumber(added, currentLanguage()) })
              : t('addGames.done')
          }
          onPress={() => onDone(fresh('library'))}
          testID="add-done-button"
        />
      </View>
      <ActionSheet
        sheet={
          asking && {
            title: t('catalog.whichConsole', { title: isolate(asking.game.title) }),
            actions: asking.choices.map(({ platform, go }) => ({
              label: platform ? PLATFORMS[platform].label : t('wantlist.anyConsole'),
              icon: 'game-controller-outline',
              onPress: go,
              testID: `add-on-${platform ?? 'any'}`,
            })),
          }
        }
        onClose={() => setAsking(null)}
      />
    </View>
  );
}
