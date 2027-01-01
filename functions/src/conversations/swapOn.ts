import { Timestamp, type Firestore } from 'firebase-admin/firestore';

import { libraryKey, type PlatformKey } from '@weloot/shared';

import { notifyUser, swapOnPush, type PushSender } from '../notifications/notifications';

// "Finished it? Swap it on" (owner, 2027-01-01): three weeks after a swap, each side is asked once about a game they
// got in it, if it's still in their library and not listed. So one swap leads to the next.

const DAY_MS = 24 * 60 * 60 * 1000;
export const SWAP_ON_DAYS = 21;
/** A run that was missed is made up for; older swaps are left alone. */
const MISSED_DAYS = 3;
/** Early evening, when people have time for it. Runs with the hourly deal reminders: another schedule would cost. */
const FROM_HOUR = 18;
const TO_HOUR = 20;
const CLOSED = ['traded', 'sold', 'removed'];

const hourInIsrael = (now: Date) =>
  Number(
    new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      hourCycle: 'h23',
      timeZone: 'Asia/Jerusalem',
    }).format(now),
  );

/** The newest swap's game that `uid` still has and doesn't offer. */
async function gameToSwapOn(db: Firestore, uid: string, conversationId: string) {
  const got = await db
    .collection('library')
    .doc(uid)
    .collection('games')
    .where('fromDeal', '==', conversationId)
    .get();
  for (const game of got.docs) {
    const { igdbGameId, platform, gameTitle } = game.data() as {
      igdbGameId: number;
      platform: PlatformKey;
      gameTitle: string;
    };
    const mine = await db
      .collection('listings')
      .where('userId', '==', uid)
      .where('igdbGameId', '==', igdbGameId)
      .get();
    const listed = mine.docs.some(
      (l) => l.get('platform') === platform && !CLOSED.includes(l.get('status') as string),
    );
    if (!listed) return { key: libraryKey(igdbGameId, platform), title: gameTitle };
  }
  return null;
}

/** Returns how many people were asked. */
export async function runSwapOn(
  deps: { db: Firestore; sender: PushSender },
  now = new Date(),
): Promise<number> {
  const hour = hourInIsrael(now);
  if (hour < FROM_HOUR || hour >= TO_HOUR) return 0;
  const { db, sender } = deps;
  const ago = (days: number) => Timestamp.fromMillis(now.getTime() - days * DAY_MS);
  const swaps = await db
    .collection('conversations')
    .where('deal.status', '==', 'completed')
    .where('deal.completedAt', '>', ago(SWAP_ON_DAYS + MISSED_DAYS))
    .where('deal.completedAt', '<=', ago(SWAP_ON_DAYS))
    .get();
  let asked = 0;
  for (const swap of swaps.docs) {
    // Marked before anything is sent: better not asked than asked twice.
    const first = await db.runTransaction(async (tx) => {
      const fresh = await tx.get(swap.ref);
      if (fresh.get('deal.swapOnAt')) return false;
      tx.update(swap.ref, { 'deal.swapOnAt': Timestamp.fromDate(now) });
      return true;
    });
    if (!first) continue;
    for (const uid of swap.get('participants') as string[]) {
      const game = await gameToSwapOn(db, uid, swap.id);
      if (!game) continue;
      const sent = await notifyUser(
        db,
        sender,
        uid,
        'deals',
        (language) => swapOnPush(language, game.title),
        { type: 'library', game: game.key },
      );
      if (sent) asked++;
    }
  }
  return asked;
}
