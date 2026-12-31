import { useEffect } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';

import { useNews } from './news';

/** Whether my rating changed since I last looked at my profile. Leaving the profile counts as having seen it. */
export function useRatingNews(onProfile: boolean): boolean {
  const auth = useAuth();
  const uid = auth.status === 'signedIn' ? auth.user.uid : '';
  const count =
    auth.status === 'signedIn' && auth.profile.status === 'ready'
      ? auth.profile.profile.ratingCount
      : null;
  const { ready, noticeRatings } = useNews();
  const seen = useNews((s) => s.noticed[uid]?.ratings);
  useEffect(() => {
    if (!uid || count === null || !ready) return;
    // The first time on this phone, what's there isn't news.
    if (seen === undefined) noticeRatings(uid, count);
    if (onProfile) return () => noticeRatings(uid, count);
  }, [uid, count, ready, seen, onProfile, noticeRatings]);
  return ready && count !== null && seen !== undefined && count > seen;
}
