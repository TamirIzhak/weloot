import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PLATFORMS, type GameRecord, type PlatformKey } from '@weloot/shared';

import { ActionSheet } from '@/components';
import { isolate } from '@/i18n';

import { GameSearchModal } from './GameSearchModal';

/** Search for a game, then its console when it's out on several. */
export function PickGame({
  visible,
  title,
  orAny = false,
  onPick,
  onClose,
  testID,
}: {
  visible: boolean;
  title: string;
  /** Any console will do is an answer too: `platform` is then undefined. */
  orAny?: boolean;
  onPick: (game: GameRecord, platform: PlatformKey | undefined) => void;
  /** The search closed, with or without a game. */
  onClose: () => void;
  /** The search is `<testID>-search`, a console `<testID>-on-<console>`. */
  testID: string;
}) {
  const { t } = useTranslation();
  /** Chosen, but on which console? */
  const [asking, setAsking] = useState<GameRecord | null>(null);
  const icon = 'game-controller-outline' as const;
  return (
    <>
      <GameSearchModal
        visible={visible}
        title={title}
        onSelect={(game) => {
          onClose();
          const [only, ...others] = game.platforms;
          if (only && others.length === 0) onPick(game, only);
          else setAsking(game);
        }}
        onClose={onClose}
        testID={`${testID}-search`}
      />
      <ActionSheet
        sheet={
          asking && {
            title: t('catalog.whichConsole', { title: isolate(asking.title) }),
            actions: [
              ...(orAny
                ? [
                    {
                      label: t('wantlist.anyConsole'),
                      icon,
                      onPress: () => onPick(asking, undefined),
                      testID: `${testID}-on-any`,
                    },
                  ]
                : []),
              ...asking.platforms.map((key) => ({
                label: PLATFORMS[key].label,
                icon,
                onPress: () => onPick(asking, key),
                testID: `${testID}-on-${key}`,
              })),
            ],
          }
        }
        onClose={() => setAsking(null)}
      />
    </>
  );
}
