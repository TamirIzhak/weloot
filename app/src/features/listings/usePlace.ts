import { useTranslation } from 'react-i18next';

import { distanceKm, findCity } from '@weloot/shared';

import { useBrowsingLocation } from '@/features/location/browsingLocation';
import { currentLanguage, formatNumber } from '@/i18n';

import type { Listing } from './useListing';

/** A listing's area in words, and how far it is from where the viewer looks (null without a location). */
export function usePlace(listing: Listing) {
  const { t } = useTranslation();
  const language = currentLanguage();
  const from = useBrowsingLocation((s) => s.location);
  const city = listing.location.cityId ? findCity(listing.location.cityId) : undefined;
  const km = from ? Math.max(1, Math.round(distanceKm(from, listing.location))) : null;
  return {
    area: city?.[language] ?? listing.location.areaName,
    distance: km === null ? null : t('listings.tile.distance', { km: formatNumber(km, language) }),
    from,
  };
}
