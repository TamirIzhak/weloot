import { useTranslation } from 'react-i18next';

import { AddGameCard, GameCoverRow } from '@/features/catalog/GameCovers';
import type { Listing } from '@/features/listings/useListing';

/**
 * A horizontal picker of someone's active listings for an offer (PRD W5): tap to include or leave out. An optional
 * first card adds a game on the spot (Quick Add).
 */
export function GamePicker({
  listings,
  selected,
  onToggle,
  onQuickAdd,
  testID,
}: {
  listings: Listing[];
  selected: ReadonlySet<string>;
  onToggle: (listingId: string) => void;
  onQuickAdd?: () => void;
  testID: string;
}) {
  const { t } = useTranslation();
  return (
    <GameCoverRow
      games={listings.map((listing) => ({ key: listing.id, ...listing }))}
      selected={selected}
      onToggle={onToggle}
      {...(onQuickAdd
        ? {
            first: (
              <AddGameCard
                label={t('offers.composer.quickAdd')}
                onPress={onQuickAdd}
                testID={`${testID}-quick-add`}
              />
            ),
          }
        : {})}
      testID={testID}
    />
  );
}
