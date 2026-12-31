import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, I18nManager, Pressable, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  libraryKey,
  MAX_WANTLIST_ITEMS,
  wantKey,
  type PlatformKey,
  type QuickMatchCard,
  type WantedNearYouInput,
} from '@weloot/shared';

import { Button, cn, EmptyState, ErrorState, Text, useToast } from '@/components';
import { addOwned, removeOwned, useOfferOwned } from '@/features/library/libraryApi';
import { dropInChest } from '@/features/wantlist/chestDrop';
import { addWant, removeWant, useWantlist } from '@/features/wantlist/wantlistApi';
import { isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

import { hideGame, loadGames, track, unhideGame } from './quickMatchApi';
import { Summary } from './Summary';
import { AnswerSign, SwipeCard, UnderCard, type Answer, type SwipeHandle } from './SwipeCard';

const BUTTONS = ['skip', 'have', 'want'] as const;

type Given = { card: QuickMatchCard; answer: Answer };

/** Ten games, one at a time, then the swaps the answers make possible. */
export function Round({
  uid,
  platforms,
  near,
  onAgain,
}: {
  uid: string;
  platforms: PlatformKey[];
  near: WantedNearYouInput | undefined;
  onAgain: () => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const [cards, setCards] = useState<QuickMatchCard[] | 'loading' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  // The round stays as it started when the consoles or the place change under it.
  const [input] = useState({ platforms, near });

  useEffect(() => {
    let left = false;
    loadGames({ platforms: input.platforms, ...(input.near ? { near: input.near } : {}) }).then(
      (result) => {
        if (!left) setCards(result.cards);
      },
      () => {
        if (!left) setCards('error');
      },
    );
    return () => {
      left = true;
    };
  }, [input, attempt]);

  if (cards === 'loading') {
    return <ActivityIndicator color={colors.primary} style={{ marginTop: 48 }} />;
  }
  if (cards === 'error') {
    return (
      <ErrorState
        title={t('quickMatch.loadFailed')}
        onRetry={() => {
          setCards('loading');
          setAttempt((n) => n + 1);
        }}
        className="m-4"
      />
    );
  }
  if (cards.length === 0) {
    return (
      <View className="flex-1 justify-center p-4">
        <EmptyState
          title={t('quickMatch.empty.title')}
          body={t('quickMatch.empty.body')}
          primaryAction={{
            label: t('quickMatch.empty.search'),
            onPress: () => router.push('/search'),
          }}
          testID="quick-match-empty"
        />
      </View>
    );
  }
  return <Deck uid={uid} cards={cards} near={near} onAgain={onAgain} />;
}

function Deck({
  uid,
  cards,
  near,
  onAgain,
}: {
  uid: string;
  cards: QuickMatchCard[];
  near: WantedNearYouInput | undefined;
  onAgain: () => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const calm = useReducedMotion();
  const wantlist = useWantlist(uid);
  const wants = wantlist.status === 'ready' ? wantlist.items.length : 0;
  const [given, setGiven] = useState<Given[]>([]);
  const [saves, setSaves] = useState<Promise<unknown>[]>([]);
  // A card that comes back (undo, or an answer that wasn't taken) is a new one, in the middle again.
  const [turn, setTurn] = useState(0);
  const top = useRef<SwipeHandle>(null);

  const left = cards.filter((card) => !given.some((g) => g.card === card));
  const [card, next] = left;
  const last = given.at(-1);

  const save = ({ card: game, answer }: Given): Promise<void> => {
    const { igdbGameId, platform, title: gameTitle, coverImageId } = game;
    if (answer === 'want') return addWant(uid, { igdbGameId, platform, gameTitle });
    if (answer === 'have') return addOwned(uid, { igdbGameId, platform, gameTitle, coverImageId });
    return hideGame(uid, igdbGameId);
  };
  const answered = (answer: Answer) => {
    if (!card) return;
    if (answer === 'want' && wants >= MAX_WANTLIST_ITEMS) {
      toast.show(t('wantlist.errors.full', { max: MAX_WANTLIST_ITEMS }), 'error');
      setTurn((n) => n + 1);
      return;
    }
    const entry = { card, answer };
    // Kept: it falls into the bar's chest, as when it's added anywhere else.
    if (answer !== 'skip' && !calm) dropInChest(card.coverImageId);
    setGiven((now) => [...now, entry]);
    track('quick_match_answered', { answer, igdb_game_id: card.igdbGameId });
    const saving = save(entry).catch(() => {
      toast.show(t('quickMatch.saveFailed'), 'error');
      setGiven((now) => now.filter((g) => g !== entry));
      setTurn((n) => n + 1);
    });
    setSaves((now) => [...now, saving]);
  };
  const undo = () => {
    if (!last) return;
    const { igdbGameId, platform } = last.card;
    setGiven((now) => now.slice(0, -1));
    setTurn((n) => n + 1);
    const undone =
      last.answer === 'want'
        ? removeWant(uid, wantKey(igdbGameId, platform))
        : last.answer === 'have'
          ? removeOwned(uid, libraryKey(igdbGameId, platform))
          : unhideGame(uid, igdbGameId);
    const saving = undone.catch(() => toast.show(t('quickMatch.saveFailed'), 'error'));
    setSaves((now) => [...now, saving]);
  };

  if (!card) {
    return (
      <Summary
        uid={uid}
        near={near}
        saves={saves}
        answers={given.map((g) => g.answer)}
        onAgain={onAgain}
      />
    );
  }
  return (
    <View className="flex-1" style={{ paddingBottom: insets.bottom + 16 }} testID="quick-match">
      <View className="flex-row gap-1.5 px-4 pb-3 pt-1" accessible={false}>
        {cards.map((c, i) => (
          <View
            key={c.igdbGameId}
            className={cn(
              'h-1.5 flex-1 rounded-full',
              i < given.length ? 'bg-primary' : 'bg-surface-raised',
            )}
          />
        ))}
      </View>
      <View className="mx-4 flex-1">
        {next ? <UnderCard key={`under-${next.igdbGameId}`} card={next} /> : null}
        <SwipeCard key={`${card.igdbGameId}-${turn}`} card={card} onAnswer={answered} ref={top} />
      </View>
      <Feedback last={last} remaining={left.length} hasPlace={near !== undefined} onUndo={undo} />
      {/* Right is yes and left is no, as in the swipe, in every language. */}
      <View className={cn('gap-2.5 px-4', I18nManager.isRTL ? 'flex-row-reverse' : 'flex-row')}>
        {BUTTONS.map((answer) => (
          <Pressable
            key={answer}
            accessibilityRole="button"
            onPress={() => top.current?.fly(answer)}
            className="h-[76px] flex-1 items-center justify-center gap-0.5 rounded-button border-[3px] border-border bg-surface active:bg-surface-raised"
            testID={`quick-match-${answer}`}
          >
            <AnswerSign answer={answer} size={34} />
            <Text variant="caption">{t(`quickMatch.${answer}`)}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** Where the last game went and who nearby cares, from real numbers; before the first answer, what's ahead. */
function Feedback({
  last,
  remaining,
  hasPlace,
  onUndo,
}: {
  last: Given | undefined;
  remaining: number;
  hasPlace: boolean;
  onUndo: () => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const offer = useOfferOwned();
  if (!last) {
    return (
      <View className="mx-4 my-3 h-[72px] flex-row items-center gap-2.5">
        <Text variant="caption" tone="secondary" className="flex-1 text-center">
          {hasPlace
            ? remaining === 1
              ? t('quickMatch.leftOne')
              : t('quickMatch.left', { games: remaining })
            : t('quickMatch.noPlace')}
        </Text>
        {hasPlace ? null : (
          <Button
            variant="secondary"
            label={t('quickMatch.choosePlace')}
            onPress={() => router.push('/location')}
            testID="quick-match-place"
          />
        )}
      </View>
    );
  }
  const { card, answer } = last;
  const title = isolate(card.title);
  const said = {
    want: [
      t('quickMatch.said.want'),
      card.offered === 0
        ? t('quickMatch.said.wantNone')
        : card.offered === 1
          ? t('quickMatch.said.offeredOne')
          : t('quickMatch.said.offered', { people: card.offered }),
    ],
    have: [
      t('quickMatch.said.have'),
      card.wanted === 0
        ? t('quickMatch.said.haveNone')
        : card.wanted === 1
          ? t('quickMatch.said.wantedOne')
          : t('quickMatch.said.wanted', { people: card.wanted }),
    ],
    skip: [t('quickMatch.said.skip', { title })],
  }[answer].join(' ');
  const kept = answer !== 'skip';
  return (
    // Looks like the app's messages, but in its own place: one over the buttons would hold up the next answer.
    <View
      className={cn(
        'mx-4 my-3 h-[72px] flex-row items-center gap-2.5 rounded-2xl',
        kept && 'bg-notice ps-4 pe-2',
      )}
    >
      <View className="flex-1" accessibilityLiveRegion="polite" testID="quick-match-said">
        {kept ? (
          <Text className="font-semibold text-on-notice" numberOfLines={1}>
            {title}
          </Text>
        ) : null}
        <Text variant="label" className={kept ? 'text-on-notice' : ''} numberOfLines={2}>
          {said}
        </Text>
      </View>
      {answer === 'have' && card.wanted > 0 ? (
        <Button
          label={t('library.offer')}
          onPress={() =>
            offer({
              igdbGameId: card.igdbGameId,
              platform: card.platform,
              gameTitle: card.title,
              coverImageId: card.coverImageId,
            })
          }
          testID="quick-match-offer"
        />
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={onUndo}
        className={cn(
          'min-h-12 items-center justify-center rounded-button px-3.5 active:opacity-80',
          kept ? 'bg-header' : 'border-2 border-border',
        )}
        testID="quick-match-undo"
      >
        <Text variant="subheading" className="text-[20px]">
          {t('quickMatch.undo')}
        </Text>
      </Pressable>
    </View>
  );
}
