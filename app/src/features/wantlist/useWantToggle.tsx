import { getAuth } from '@react-native-firebase/auth';
import { useTranslation } from 'react-i18next';
import { useReducedMotion } from 'react-native-reanimated';

import { alsoPlaysOn, MAX_WANTLIST_ITEMS, wantKey, type PlatformKey } from '@weloot/shared';

import { useToast } from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { useRequireAuth } from '@/features/auth/authGate';
import { useStill } from '@/features/home/still';
import { registerForPush } from '@/features/notifications/push';

import { StashDrop } from './StashDrop';
import { addWant, removeWant, useWantlist, type NewWant } from './wantlistApi';

/**
 * Want list hearts for a screen (search results, game page): one listener for the whole screen. Guests get the
 * sign-in sheet ("wantlist": an account, no phone), then the game is added.
 */
export function useWantToggle() {
  const { t } = useTranslation();
  const toast = useToast();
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

  const toggle = (want: NewWant & { coverImageId?: string | undefined }) => {
    requireAuth('wantlist', () => {
      // Runs right after sign-in too, when this render still has the guest state: ask Auth for the user.
      const signedIn = getAuth().currentUser?.uid;
      if (!signedIn) return;
      useStill.getState().hold();
      const wish = wishFor(want.igdbGameId, want.platform);
      if (wish) {
        removeWant(signedIn, wish.id).catch(() =>
          toast.show(t('wantlist.errors.saveFailed'), 'error'),
        );
        return;
      }
      if (count >= MAX_WANTLIST_ITEMS) {
        toast.show(t('wantlist.errors.full', { max: MAX_WANTLIST_ITEMS }), 'error');
        return;
      }
      addWant(signedIn, want).then(
        () => {
          toast.show(
            t('wantlist.added', { title: want.gameTitle, total: count + 1 }),
            'success',
            undefined,
            calm ? undefined : <StashDrop coverImageId={want.coverImageId} />,
          );
          // A push when the game shows up nearby is the point of the list: ask with the first one.
          if (count === 0) void registerForPush(true);
        },
        () => toast.show(t('wantlist.errors.saveFailed'), 'error'),
      );
    });
  };

  return { isWanted, wishFor, toggle };
}
