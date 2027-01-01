import { useTranslation } from 'react-i18next';
import { I18nManager } from 'react-native';

import { PLATFORMS } from '@weloot/shared';

import { usePerfect } from '@/features/matches/perfect';
import { currentLanguage, formatNumber, formatPrice, isolate } from '@/i18n';

import type { ListingTileData } from './ListingTile';

/**
 * One line of facts in the app's direction. In Hebrew each starts with a right-to-left mark: after a console's
 * English name, Android would otherwise read the distance's number as English too.
 */
export const facts = (parts: readonly (string | undefined)[]) =>
  parts
    .filter(Boolean)
    .map((part) => `${I18nManager.isRTL ? '\u200F' : ''}${part}`)
    .join(' · ');

/** A listing's facts as words, the same on every kind of card, and all of them together for screen readers. */
export function useListingLabels(item: ListingTileData) {
  const { t } = useTranslation();
  const language = currentLanguage();
  const perfect = usePerfect((s) => s.ids.has(item.id)) && item.isForTrade;
  const amount =
    item.isForSale && item.askingPriceAgorot !== undefined
      ? formatPrice(item.askingPriceAgorot, language)
      : undefined;
  const distance =
    item.distanceKm !== undefined
      ? t('listings.tile.distance', {
          km: formatNumber(Math.max(1, Math.round(item.distanceKm)), language),
        })
      : undefined;
  const wantsYours = item.wantsYours
    ? t('listings.tile.wantsYours', { title: item.wantsYours })
    : undefined;
  const worksOn = item.worksOn
    ? t('listings.tile.worksOn', { console: isolate(PLATFORMS[item.worksOn].label) })
    : undefined;
  const copies =
    (item.copies ?? 1) > 1
      ? t('listings.tile.copies', { n: formatNumber(item.copies ?? 1, language) })
      : undefined;
  const all = [
    item.gameTitle,
    item.justListed ? t('listings.tile.justListed') : null,
    copies,
    PLATFORMS[item.platform].label,
    worksOn,
    t(`listings.condition.${item.condition}`),
    // Price, "Trade", or both ("Trade · ₪150").
    [item.isForTrade ? t('listings.form.forTrade') : null, amount].filter(Boolean).join(' · '),
    perfect ? t('listings.detail.matchTitle') : null,
    wantsYours,
    item.hasPhotos ? t('listings.photos.badge') : null,
    [item.areaName, distance].filter(Boolean).join(', ') || null,
  ]
    .filter(Boolean)
    .join(', ');
  return { amount, distance, wantsYours, worksOn, copies, perfect, all };
}
