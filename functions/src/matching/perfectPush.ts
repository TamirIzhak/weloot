import type { Firestore } from 'firebase-admin/firestore';

import { wantsNotification } from '@weloot/shared';

import { decidePush, limitsOf, type AlertState } from '../alerts/alerts';
import { notifyUser, type PushSender } from '../notifications/notifications';
import type { NewPerfect } from './matches';

const TEXT = {
  en: { title: 'A perfect match on WeLoot', body: '{name} wants your {mine} and has {theirs}' },
  he: { title: 'התאמה מושלמת ב־WeLoot', body: '{name} רוצה את {mine} שלך, ובתמורה יש {theirs}' },
} as const;

/**
 * Tells a user that someone's want list just made a perfect match with them (PRD W3). It counts as an alert: same
 * setting, same limits (5 a day, one per person in 6 hours), and only within their search radius.
 */
export async function notifyPerfectMatch(
  db: Firestore,
  sender: PushSender,
  { uid, other, match }: NewPerfect,
  now = new Date(),
): Promise<boolean> {
  const [theirId, myId] = [match.theirListingIds[0], match.myListingIds[0]];
  if (!theirId || !myId) return false;
  const [settings, person, theirs, mine, limits] = await Promise.all([
    db.doc(`users/${uid}/private/settings`).get(),
    db.doc(`users/${other}`).get(),
    db.doc(`listings/${theirId}`).get(),
    db.doc(`listings/${myId}`).get(),
    limitsOf(db),
  ]);
  const radius = (settings.get('searchRadiusKm') as number | undefined) ?? 25;
  if ((match.distanceKm ?? 0) > radius) return false;
  const prefs = settings.get('notificationPrefs') as Record<string, boolean> | undefined;
  const tokens = (settings.get('fcmTokens') as string[] | undefined) ?? [];
  const names = {
    name: person.get('username') as string | undefined,
    mine: mine.get('gameTitle') as string | undefined,
    theirs: theirs.get('gameTitle') as string | undefined,
  };
  if (!names.name || !names.mine || !names.theirs) return false;
  // Don't spend the day's count on a push that can't go out.
  if (tokens.length === 0 || !wantsNotification(prefs, 'alerts')) return false;

  const stateRef = db.doc(`alertState/${uid}`);
  const allowed = await db.runTransaction(async (tx) => {
    const state = (await tx.get(stateRef)).data() as AlertState | undefined;
    const decision = decidePush(state, `m_${other}`, now, limits);
    if (decision.push) tx.set(stateRef, decision.state);
    return decision.push;
  });
  if (!allowed) return false;
  return notifyUser(
    db,
    sender,
    uid,
    'alerts',
    (language) => ({
      title: TEXT[language].title,
      body: Object.entries(names).reduce(
        (text, [key, value]) => text.replace(`{${key}}`, () => value ?? ''),
        TEXT[language].body as string,
      ),
    }),
    { type: 'listing', listingId: theirId, source: 'match' },
  );
}
