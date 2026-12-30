import { z } from 'zod';

// Feedback from Settings (PRD §9-D): a bug, an idea or a question, for the team to read in the console.

export const FEEDBACK_KINDS = ['bug', 'idea', 'question'] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

export const FEEDBACK_TEXT_MIN = 5;
export const FEEDBACK_TEXT_MAX = 2000;
export const FEEDBACK_PHOTOS_MAX = 3;
export const FEEDBACK_CONTACT_MAX = 120;

/** Where a screenshot goes. Only signed-in people can add one; nobody but the team opens it. */
export const feedbackPhotoPath = (uid: string, photoId: string) => `feedback/${uid}/${photoId}.jpg`;

/** What helps to find a bug. No personal data. */
const appInfoSchema = z.object({
  version: z.string().max(20),
  /** The over-the-air update that is running, when there is one. */
  update: z.string().max(60).optional(),
  os: z.string().max(40),
  device: z.string().max(80).optional(),
  language: z.enum(['en', 'he']),
});
export type FeedbackAppInfo = z.infer<typeof appInfoSchema>;

/** What the app sends to `sendFeedback`. */
export const feedbackInputSchema = z.object({
  kind: z.enum(FEEDBACK_KINDS),
  text: z.string().trim().min(FEEDBACK_TEXT_MIN).max(FEEDBACK_TEXT_MAX),
  /** An email or phone number, only when the person wants an answer. */
  contact: z.string().trim().min(1).max(FEEDBACK_CONTACT_MAX).optional(),
  photoIds: z
    .array(z.string().regex(/^[a-z0-9]{8,40}$/))
    .min(1)
    .max(FEEDBACK_PHOTOS_MAX)
    .optional(),
  app: appInfoSchema,
});
export type FeedbackInput = z.infer<typeof feedbackInputSchema>;

/** Stable `details.reason` values of `sendFeedback`. */
export type SendFeedbackError = 'invalidInput' | 'rateLimited';
