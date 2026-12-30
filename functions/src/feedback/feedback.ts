import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';

import { feedbackInputSchema, feedbackPhotoPath, type SendFeedbackError } from '@weloot/shared';

import { consume, type Limit } from '../limits/rateLimit';

// Feedback from Settings (PRD §9-D): lands in `feedback` for the team to read in the console. Written only here
// (rules deny clients), so nobody can flood it or write in someone else's name.

const DAY_MS = 24 * 60 * 60 * 1000;
export const FEEDBACK_PER_DAY: Limit = { max: 10, windowMs: DAY_MS };
/** All guests together: there's no account to count by. */
export const GUEST_FEEDBACK_PER_DAY: Limit = { max: 100, windowMs: DAY_MS };

const invalid = () =>
  new HttpsError('invalid-argument', 'Feedback failed: invalidInput', {
    reason: 'invalidInput' satisfies SendFeedbackError,
  });

/** Saves a message to the team. Guests can write too: someone who can't sign in needs it most. */
export async function handleSendFeedback(
  auth: CallableRequest['auth'],
  data: unknown,
  deps: { db: Firestore; fileExists(path: string): Promise<boolean>; now?: () => Date },
): Promise<{ ok: true }> {
  const input = feedbackInputSchema.safeParse(data);
  if (!input.success) throw invalid();
  const { photoIds, ...feedback } = input.data;
  // Only signed-in people can upload a screenshot.
  if (photoIds && !auth) throw invalid();
  const photoPaths = auth ? photoIds?.map((photoId) => feedbackPhotoPath(auth.uid, photoId)) : [];
  const found = await Promise.all((photoPaths ?? []).map((path) => deps.fileExists(path)));
  if (found.includes(false)) throw invalid();

  const now = deps.now?.() ?? new Date();
  await consume(
    deps.db,
    auth?.uid ?? 'guests',
    'sendFeedback',
    auth ? FEEDBACK_PER_DAY : GUEST_FEEDBACK_PER_DAY,
    now,
  );
  await deps.db.collection('feedback').add({
    ...feedback,
    ...(auth ? { userId: auth.uid } : {}),
    ...(photoPaths?.length ? { photoPaths } : {}),
    status: 'new',
    createdAt: Timestamp.fromDate(now),
  });
  return { ok: true };
}

/** Account deletion cleanup: what the person wrote to us, their contact and their screenshots. */
export function deleteFeedbackOf(db: Firestore, deleteFiles: (prefix: string) => Promise<void>) {
  return async (uid: string) => {
    const sent = await db.collection('feedback').where('userId', '==', uid).get();
    for (const { ref } of sent.docs) await ref.delete();
    await deleteFiles(`feedback/${uid}/`);
  };
}
