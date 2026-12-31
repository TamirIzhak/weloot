import { getAuth } from '@react-native-firebase/auth';
import { useTranslation } from 'react-i18next';
import { useReducedMotion } from 'react-native-reanimated';

import { alsoPlaysOn, MAX_WANTLIST_ITEMS, wantKey, type PlatformKey } from '@weloot/shared';

import { useSave, useToast } from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { useRequireAuth } from '@/features/auth/authGate';
import { useStill } from '@/features/home/still';
import { registerForPush } from '@/features/notifications/push';

import { dropInChest } from './chestDrop';
import { CHEST_OPENING_MS, SHUTS } from './chestMotion';
import { StashDrop } from './StashDrop';
import { addWant, removeWant, setMarks, useWantlist, type NewWant, type Want } from './wantlistApi';

/** A listing as its card or page has it. */
export type Offer = NewWant & {
  id: string;
  platform: PlatformKey;
  coverImageId?: string | undefined;
  /** More than one: the card stands for the game, not for one offer (Home). */
  copies?: number;
};

/**
 * Want list hearts for a screen (search results, game page): one listener for the whole screen. Guests get the
 * sign-in sheet ("wantlist": an account, no phone), then the game is added.
 */
export function useWantToggle() {
  const { t } = useTranslation();
  const toast = useToast();
  const save = useSave();
  const calm = useReducedMotion();
  const auth = useAuth();
  const requireAuth = useRequireAuth();
  const uid = auth.status === 'signedIn' ? auth.user.uid : undefined;
  const wantlist = useWantlist(uid);
  const items = wantlist.status === 'ready' ? wantlist.items : [];
  const count = items.length;

  /** The wish a copy answers: for its own console, or for a newer one it plays on. */
  const wishFor = (igdbGameId: number, platform?: PlatformKey) =>
    items.find((item) => item.id === wantKey(igdbGameId, platform)) ??
    items.find(
      (item) =>
        platform !== undefined &&
        item.igdbGameId === igdbGameId &&
        item.platform !== undefined &&
        alsoPlaysOn({ platform, gameTitle: item.gameTitle }).includes(item.platform),
    );
  const isWanted = (igdbGameId: number, platform?: PlatformKey) =>
    wishFor(igdbGameId, platform) !== undefined;

  const marksOf = (offer: Offer) => wishFor(offer.igdbGameId, offer.platform)?.listingIds ?? [];
  /** This very offer was tapped, not another copy of its game (#260). */
  const isMarked = (offer: Offer) =>
    (offer.copies ?? 1) > 1
      ? isWanted(offer.igdbGameId, offer.platform)
      : marksOf(offer).includes(offer.id);
  /** Taking this mark off takes the game off Wanted: no other offer of it is marked. */
  const isLastMark = (offer: Offer) => (offer.copies ?? 1) > 1 || marksOf(offer).length < 2;

  /**
   * The game falls into the tab bar's chest and then the message comes up, out of its way. On a page without the bar,
   * the message brings a chest along.
   */
  const tell = (
    text: string,
    coverImageId: string | undefined,
    options: { title: string; undo: () => void },
  ) => {
    if (calm) toast.show(text, 'success', options);
    else if (dropInChest(coverImageId))
      setTimeout(() => toast.show(text, 'success', options), CHEST_OPENING_MS * SHUTS);
    else
      toast.show(text, 'success', {
        ...options,
        picture: <StashDrop coverImageId={coverImageId} />,
      });
  };

  /** Marks an offer, with its game on Wanted; or takes the mark off, and the game with the last one. */
  const toggleOffer = (offer: Offer) => {
    const wish = wishFor(offer.igdbGameId, offer.platform);
    if (!uid || !wish || (isMarked(offer) && isLastMark(offer))) {
      toggle(offer, (offer.copies ?? 1) > 1 ? undefined : offer.id);
      return;
    }
    const marks = marksOf(offer);
    const marked = marks.includes(offer.id);
    mark(
      uid,
      wish.id,
      marked ? marks.filter((id) => id !== offer.id) : [...marks, offer.id],
      () => {
        if (marked) return;
        tell(t('wantlist.marked'), offer.coverImageId, {
          title: offer.gameTitle,
          undo: () => mark(uid, wish.id, marks),
        });
      },
    );
  };

  /** Every change here keeps Home still and has the same way to fail. */
  const change = (action: () => Promise<unknown>, done?: () => void) =>
    save(
      () => {
        useStill.getState().hold();
        return action();
      },
      t('wantlist.errors.saveFailed'),
      done,
    );
  const mark = (user: string, id: string, listingIds: readonly string[], done?: () => void) =>
    change(() => setMarks(user, id, listingIds), done);

  /** Off Wanted; the message can put it back as it was, with its marks. */
  const remove = (user: string, wish: Want) =>
    change(
      () => removeWant(user, wish.id),
      () =>
        toast.show(t('wantlist.removed'), 'success', {
          title: wish.gameTitle,
          undo: () => change(() => addWant(user, wish, wish.listingIds)),
        }),
    );
  const add = (
    user: string,
    want: NewWant & { coverImageId?: string | undefined },
    listingId?: string,
  ) =>
    change(
      () => addWant(user, want, listingId ? [listingId] : []),
      () => {
        tell(t('wantlist.added'), want.coverImageId, {
          title: want.gameTitle,
          undo: () => change(() => removeWant(user, wantKey(want.igdbGameId, want.platform))),
        });
        // A push when the game shows up nearby is the point of the list: ask with the first one.
        if (count === 0) void registerForPush(true);
      },
    );

  const toggle = (want: NewWant & { coverImageId?: string | undefined }, listingId?: string) => {
    requireAuth('wantlist', () => {
      // Runs right after sign-in too, when this render still has the guest state: ask Auth for the user.
      const signedIn = getAuth().currentUser?.uid;
      if (!signedIn) return;
      const wish = wishFor(want.igdbGameId, want.platform);
      if (wish) {
        remove(signedIn, wish);
        return;
      }
      if (count >= MAX_WANTLIST_ITEMS) {
        toast.show(t('wantlist.errors.full', { max: MAX_WANTLIST_ITEMS }), 'error');
        return;
      }
      add(signedIn, want, listingId);
    });
  };

  return { isWanted, wishFor, toggle, isMarked, isLastMark, toggleOffer, remove };
}
