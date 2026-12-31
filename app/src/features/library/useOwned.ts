import { useTranslation } from 'react-i18next';

import { libraryKey } from '@weloot/shared';

import { useSave, useToast } from '@/components';
import { useWantToggle } from '@/features/wantlist/useWantToggle';
import { addWant, removeWant, type Want } from '@/features/wantlist/wantlistApi';

import { addOwned, removeOwned, type NewOwned } from './libraryApi';

/** Puts games in the user's library and takes them out, each with a message that can take it back. */
export function useOwned(uid: string) {
  const { t } = useTranslation();
  const toast = useToast();
  const save = useSave();
  const { wishFor } = useWantToggle();
  const failed = t('library.saveFailed');

  const takeOut = (game: NewOwned) =>
    save(() => removeOwned(uid, libraryKey(game.igdbGameId, game.platform)), failed);

  const remove = (game: NewOwned) =>
    save(
      () => removeOwned(uid, libraryKey(game.igdbGameId, game.platform)),
      failed,
      () =>
        toast.show(t('library.removed'), 'success', {
          title: game.gameTitle,
          undo: () => save(() => addOwned(uid, game), failed),
        }),
    );

  const offWanted = (wish: Want) =>
    save(
      () => removeWant(uid, wish.id),
      t('wantlist.errors.saveFailed'),
      () =>
        toast.show(t('library.offWanted'), 'success', {
          title: wish.gameTitle,
          undo: () =>
            save(() => addWant(uid, wish, wish.listingIds), t('wantlist.errors.saveFailed')),
        }),
    );

  /** Nothing leaves Wanted without an answer: the user didn't touch that list. */
  const add = (game: NewOwned) =>
    save(
      () => addOwned(uid, game),
      failed,
      () => {
        const wish = wishFor(game.igdbGameId, game.platform);
        toast.show(t('library.added'), 'success', {
          title: game.gameTitle,
          ...(wish
            ? {
                ask: {
                  question: t('library.stillWanted'),
                  yes: { label: t('library.stillWantedYes'), onPress: () => offWanted(wish) },
                  no: { label: t('library.stillWantedNo') },
                  mistake: { label: t('library.stillWantedMistake'), onPress: () => takeOut(game) },
                },
              }
            : { undo: () => takeOut(game) }),
        });
      },
    );

  return { add, remove };
}
