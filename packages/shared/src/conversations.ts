import { z } from 'zod';

import { offerInputSchema, type OfferDoc } from './schemas';

// Conversations, offers and deals (PRD W5, #23): what the app sends to the callables, and the shapes they share.
// Status fields are server-only; every change goes through these functions and the state machines.

const id = z.string().min(1).max(128);

/** One conversation per two people (#326): its ID is derived, the same from either side, so both find it. */
export function conversationIdFor(a: string, b: string): string {
  return ['p', ...[a, b].sort()].join('_');
}

/** Offers one person can have waiting for the other at a time. */
export const PENDING_OFFERS_MAX = 20;
/** The latest games a conversation remembers talking about. */
export const ABOUT_MAX = 50;
/** How long a finished swap asks for its rating. */
export const RATING_DAYS = 14;

export const MESSAGE_TEXT_MAX = 2000;

export const startConversationInputSchema = z.discriminatedUnion('opener', [
  z.object({
    listingId: id,
    opener: z.literal('question'),
    text: z.string().trim().min(1).max(MESSAGE_TEXT_MAX),
  }),
  z.object({ listingId: id, opener: z.literal('offer'), offer: offerInputSchema }),
]);
export type StartConversationInput = z.infer<typeof startConversationInputSchema>;
export type StartConversationResult = { conversationId: string; created: boolean };

/** Photos in a chat (#167): uploaded first, then sent as part of a message. */
export const MESSAGE_PHOTOS_MAX = 5;
const PHOTO_ID = /^[a-z0-9]{8,40}$/;

/** Where a chat photo is stored. Storage Rules: only the two participants read it, only its sender writes it. */
export const chatPhotoPath = (conversationId: string, uid: string, photoId: string) =>
  `conversations/${conversationId}/${uid}/${photoId}.jpg`;

/** One file of any kind in a message (#167); only its size is limited. */
export const MESSAGE_FILE_MAX_BYTES = 10 * 1024 * 1024;
export const MESSAGE_FILE_NAME_MAX = 120;

/**
 * Files that install or run programs are refused (owner, 2026-12-30): a stranger's app is how viruses spread. Storage
 * Rules have the same list.
 */
const PROGRAM_FILE =
  /\.(apk|apks|apkm|xapk|aab|ipa|exe|msi|bat|cmd|com|scr|ps1|vbs|jar|dmg|pkg|deb)[\s.]*$/i;
export const isProgramFile = (name: string) => PROGRAM_FILE.test(name);

/** Where a chat file is stored: next to the sender's photos, without an extension. */
export const chatFilePath = (conversationId: string, uid: string, fileId: string) =>
  `conversations/${conversationId}/${uid}/${fileId}`;

/** Text, photos, a file, or any of them together. */
export const sendMessageInputSchema = z
  .object({
    conversationId: id,
    text: z.string().trim().min(1).max(MESSAGE_TEXT_MAX).optional(),
    photoIds: z.array(z.string().regex(PHOTO_ID)).min(1).max(MESSAGE_PHOTOS_MAX).optional(),
    file: z
      .object({
        id: z.string().regex(PHOTO_ID),
        name: z
          .string()
          .trim()
          .min(1)
          .max(MESSAGE_FILE_NAME_MAX)
          .refine((name) => !isProgramFile(name), { message: 'Programs are not allowed' }),
      })
      .optional(),
  })
  .refine((m) => m.text !== undefined || m.photoIds !== undefined || m.file !== undefined, {
    message: 'A message needs text, photos or a file',
  });
export type SendMessageInput = z.infer<typeof sendMessageInputSchema>;

/** `counterOf`: the other side's pending offer that this one answers and replaces. */
export const sendOfferInputSchema = z.object({
  conversationId: id,
  offer: offerInputSchema,
  counterOf: id.optional(),
});
export type SendOfferInput = z.infer<typeof sendOfferInputSchema>;
export type SendOfferResult = { offerId: string };

export const OFFER_RESPONSES = ['accept', 'decline', 'withdraw'] as const;
export type OfferResponse = (typeof OFFER_RESPONSES)[number];
export const respondToOfferInputSchema = z.object({
  conversationId: id,
  offerId: id,
  action: z.enum(OFFER_RESPONSES),
});
export type RespondToOfferInput = z.infer<typeof respondToOfferInputSchema>;

export const markReadInputSchema = z.object({ conversationId: id });

/**
 * Deal actions (PRD W6, #47) by a participant: `confirm` ("Swapped" / "Yes, we swapped"; closes the caller's games
 * still reserved in the deal), `dispute` ("No, it didn't happen"), `cancel` (before anyone confirmed, with a reason).
 */
export const DEAL_ACTIONS = ['confirm', 'dispute', 'cancel'] as const;
export type DealAction = (typeof DEAL_ACTIONS)[number];
export const dealActionInputSchema = z
  .object({
    conversationId: id,
    offerId: id,
    action: z.enum(DEAL_ACTIONS),
    reason: z.string().trim().min(1).max(300).optional(),
  })
  .refine((input) => input.action !== 'cancel' || input.reason !== undefined, {
    message: 'Cancelling a deal needs a reason',
    path: ['reason'],
  });
export type DealActionInput = z.infer<typeof dealActionInputSchema>;

/** Rating the other trader after a completed deal (PRD W9, #36): 1–5 stars and an optional comment. */
export const rateUserInputSchema = z.object({
  conversationId: id,
  offerId: id,
  stars: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional(),
});
export type RateUserInput = z.infer<typeof rateUserInputSchema>;

/** A rating's ID: one per deal and rater (PRD §10 `ratings/{offerId_raterId}`). */
export const ratingIdFor = (offerId: string, raterId: string) => `${offerId}_${raterId}`;

/** The new average after one more rating, kept to two decimals. */
export function addToAverage(average: number, count: number, stars: number): number {
  return Math.round(((average * count + stars) / (count + 1)) * 100) / 100;
}

/** Stable `details.reason` values of the conversation and offer callables. */
export type ConversationError =
  | 'invalidInput'
  | 'listingUnavailable'
  | 'ownListing'
  | 'blocked'
  | 'notFound'
  | 'notParticipant'
  | 'itemNotYours'
  | 'itemNotTheirs'
  | 'notForSale'
  | 'cashPayer'
  | 'offerNotPending'
  | 'notRecipient'
  | 'notSender'
  | 'offerExpired'
  | 'tooManyOffers'
  | 'noDeal'
  | 'invalidTransition'
  | 'alreadyConfirmed'
  | 'notInDeal'
  | 'notCompleted'
  | 'alreadyRated'
  | 'rateLimited';

/**
 * System messages carry an event code, not text, so each participant reads them in their own language (PRD §3.5).
 */
export const SYSTEM_EVENTS = [
  'offer_countered',
  'offer_accepted',
  'offer_declined',
  'offer_withdrawn',
  'offer_expired',
  'offer_invalidated',
  /** Someone confirmed the swap; the other is asked "Did you swap?". */
  'deal_confirmed',
  'deal_completed',
  'deal_cancelled',
  'deal_disputed',
  'deal_unconfirmed',
  /** 2 days after acceptance, nobody has closed it yet. */
  'deal_swap_reminder',
  /** Day 1 and 3 of waiting for the second confirmation. */
  'deal_confirm_reminder',
] as const;
export type SystemEvent = (typeof SYSTEM_EVENTS)[number];

/** What an offer shows of one game (copied at send time; see `offerSchema.items`). */
export type OfferItem = OfferDoc['items'][string];
