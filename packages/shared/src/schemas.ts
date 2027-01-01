import { z } from 'zod';

import { AVATARS } from './avatars';
import {
  ALERT_SOURCES,
  CONDITIONS,
  CONVERSATION_OPENERS,
  LANGUAGES,
  MESSAGE_TYPES,
  PLATFORM_KEYS,
  REPORT_REASONS,
  REPORT_TARGETS,
  type PlatformKey,
} from './enums';
import { GENRE_KEYS, type GenreKey } from './genres';
import { DEAL_STATUSES, LISTING_STATUSES, OFFER_STATUSES } from './machines';
import {
  ASKING_PRICE_MAX_AGOROT,
  ASKING_PRICE_MIN_AGOROT,
  CASH_TOP_UP_MAX_AGOROT,
  isWholeShekelAmount,
} from './money';

// Firestore document shapes (PRD §8). Used to validate Cloud Function input/output and documents read from
// Firestore. Fields marked 🔒 in the PRD are written only by Functions; Security Rules enforce that.

/** A Firestore Timestamp from either SDK (admin or client): anything with `toMillis()`. */
export type TimestampLike = { toMillis: () => number };
export const timestampSchema = z.custom<TimestampLike>(
  (value) =>
    typeof value === 'object' &&
    value !== null &&
    'toMillis' in value &&
    typeof (value as { toMillis: unknown }).toMillis === 'function',
  { message: 'Expected a Firestore Timestamp' },
);

const id = z.string().min(1).max(128);
const uid = id;
const platform = z.enum(PLATFORM_KEYS as [PlatformKey, ...PlatformKey[]]);
const timestamps = { createdAt: timestampSchema, updatedAt: timestampSchema };

/** A point in Israel with its geohash. Public docs only hold area-level points (`snapToArea`, PRD W2, §12). */
export const geoSchema = z.object({
  lat: z.number().min(29).max(34),
  lng: z.number().min(34).max(36),
  geohash: z.string().min(4).max(12),
});

/** 3–20 English letters, digits or `_` (PRD W1). */
export const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;
export const usernameSchema = z.string().regex(USERNAME_PATTERN);

/** A locality from the shared list (cities.ts): its CBS code, displayed in the reader's language. */
export const cityIdSchema = z.string().regex(/^[1-9][0-9]{0,5}$/);

/** Contact email (PRD W1): stored lower-case in private settings, never shown to other users. */
export const emailSchema = z.email().max(254);

/**
 * A first or last name: letters in any language, with spaces, hyphens, apostrophes or dots inside ("Ben-David",
 * "O'Neil"). Private: shown only to people the user is in a conversation with (PRD W1).
 */
export const PERSON_NAME_PATTERN = /^\p{L}[\p{L}\p{M} '’.-]{0,39}$/u;
export const personNameSchema = z.string().regex(PERSON_NAME_PATTERN);

/** Emails are stored trimmed and lower-case. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * `users/{uid}`: the PUBLIC profile, readable by everyone incl. guests (PRD W1, listings show their owner).
 * Holds nothing private: no phone number (it stays in Firebase Auth), no tokens, no settings. 🔒 fields start at 0
 * and only Functions change them.
 */
export const userProfileSchema = z.object({
  username: usernameSchema,
  usernameLower: z.string(),
  ratingAvg: z.number().min(0).max(5),
  ratingCount: z.number().int().min(0),
  completedTrades: z.number().int().min(0),
  /** The character they chose (#232); one this version doesn't know counts as none. */
  avatar: z.enum(AVATARS).optional().catch(undefined).optional(),
  /** Their own photo, shown instead of the character. */
  photoPath: z.string().optional(),
  deletedAt: timestampSchema.optional(),
  ...timestamps,
});
export type UserProfile = z.infer<typeof userProfileSchema>;

/** `users/{uid}/private/settings`: readable and writable only by the owner (and Functions). */
export const userSettingsSchema = z.object({
  preferredLanguage: z.enum(LANGUAGES),
  tosVersion: z.string().min(1),
  tosAcceptedAt: timestampSchema,
  /** The user confirmed they're 16 or older (OPEN-9 default). */
  ageConfirmed: z.literal(true),
  firstName: personNameSchema,
  lastName: personNameSchema,
  email: emailSchema,
  /** Explicit opt-in to promotional messages (a separate, unticked checkbox). */
  marketingOptIn: z.boolean(),
  /** When the user opted in; absent while they haven't. */
  marketingOptInAt: timestampSchema.optional(),
  fcmTokens: z.array(z.string()).max(10),
  /** Which pushes the user wants (PRD §9-D); a missing kind means on. Not a record: that requires every kind (#266). */
  notificationPrefs: z
    .object({
      offers: z.boolean(),
      messages: z.boolean(),
      deals: z.boolean(),
      alerts: z.boolean(),
    })
    .partial()
    .optional(),
  blockedUserIds: z.array(uid).max(500),
  /** 🔒 Who blocked this user (set by the block function): their listings stay out of this user's feeds too. */
  blockedByUserIds: z.array(uid).optional(),
  searchRadiusKm: z.number().int().min(1).max(200),
  ...timestamps,
});
export type UserSettings = z.infer<typeof userSettingsSchema>;

/** Push notification kinds the user can switch off in Settings (PRD §9-D, §10). */
export const NOTIFICATION_KINDS = ['offers', 'messages', 'deals', 'alerts'] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/** Whether a kind of push is on (on unless switched off). */
export function wantsNotification(
  prefs: Partial<Record<NotificationKind, boolean>> | undefined,
  kind: NotificationKind,
): boolean {
  return prefs?.[kind] !== false;
}

/** Most devices kept per user for pushes. */
export const MAX_PUSH_TOKENS = 10;
export const pushTokenInputSchema = z.object({ token: z.string().min(1).max(4096) });

/** What the profile-setup step submits (validated in the app; Security Rules enforce the same rules). */
export const profileSetupInputSchema = z.object({
  username: usernameSchema,
  firstName: personNameSchema,
  lastName: personNameSchema,
  email: emailSchema,
  marketingOptIn: z.boolean(),
  acceptedTerms: z.literal(true),
});
export type ProfileSetupInput = z.infer<typeof profileSetupInputSchema>;

export const usernameDocSchema = z.object({ uid });

const latitude = z.number().min(29).max(34);
const longitude = z.number().min(34).max(36);

/**
 * `users/{uid}/locations/{id}`: a saved address for posting (PRD W2), like Wolt. Owner-only: the exact address
 * and point never leave this doc; listings get an area-level copy (`listingLocationSchema`).
 */
export const savedLocationInputSchema = z.object({
  label: z.string().trim().min(1).max(30),
  address: z.string().trim().min(1).max(200),
  lat: latitude,
  lng: longitude,
  /** CBS code of the locality, when the address could be matched to one. */
  cityId: cityIdSchema.optional(),
  /** What others see on a listing, e.g. "Ramat Gan" (the locality or nearest one). */
  areaName: z.string().trim().min(1).max(60),
});
export type SavedLocationInput = z.infer<typeof savedLocationInputSchema>;
export const savedLocationSchema = savedLocationInputSchema.extend(timestamps);
export type SavedLocation = z.infer<typeof savedLocationSchema>;

/** Most saved addresses per user (enforced in the app; plenty for home, work, family…). */
export const MAX_SAVED_LOCATIONS = 10;

/** A listing's public location (🔒, set by the publish function): area only, never the saved address. */
export const listingLocationSchema = geoSchema.extend({
  areaName: z.string().min(1).max(60),
  cityId: cityIdSchema.optional(),
});
export type ListingLocation = z.infer<typeof listingLocationSchema>;

/**
 * `games/{igdbId}` 🔒: the catalog, synced from IGDB by a Cloud Function (PRD §5.1); readable by everyone.
 * `platforms` holds only the consoles WeLoot supports.
 */
export const gameSchema = z.object({
  title: z.string().min(1),
  slug: z.string().min(1),
  platforms: z.array(platform).min(1),
  platformIds: z.array(z.number().int()),
  coverImageId: z.string().optional(),
  releaseDate: timestampSchema.optional(),
  genres: z.array(z.string()),
  altNames: z.array(z.string()),
  similarGameIds: z.array(z.number().int()),
  /** IGDB's `updated_at` (Unix seconds), for incremental syncs. */
  igdbUpdatedAt: z.number().int(),
});
export type Game = z.infer<typeof gameSchema>;

/** A game on one of Home's boards. */
const boardGameSchema = gameSchema
  .pick({ title: true, platforms: true, coverImageId: true })
  .extend({
    igdbGameId: z.number().int().positive(),
  });
export type BoardGame = z.infer<typeof boardGameSchema>;
/** With how many people swapped it, or want it. */
const countedGameSchema = boardGameSchema.extend({ count: z.number().int().positive() });
export type CountedGame = z.infer<typeof countedGameSchema>;

/**
 * `config/home` 🔒: what Home says about all of WeLoot, worked out once a night. Traders are
 * only IDs: their name and picture come from their public profile, so a deleted account shows nobody. A board without enough behind it is empty, and Home leaves it out.
 */
export const homeBoardsSchema = z.object({
  /** Came out lately, newest first. */
  released: z.array(boardGameSchema).default([]),
  /** Most swapped, most first. */
  swapped: z.array(countedGameSchema).default([]),
  /** Most wanted, most first. */
  wanted: z.array(countedGameSchema).default([]),
  /** Who swapped with the most people, most first. */
  traders: z.array(z.object({ userId: uid, count: z.number().int().positive() })).default([]),
});
export type HomeBoards = z.infer<typeof homeBoardsSchema>;

export const barcodeSchema = z.object({
  igdbGameId: z.number().int(),
  platform,
  confirmations: z.number().int().min(1),
  trusted: z.boolean(),
});

export const listingClosedWithSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('deal'), userId: uid, conversationId: id }),
  z.object({ kind: z.literal('outside') }),
]);

/** Most games a listing can ask for in a swap (#173). */
export const MAX_SWAP_FOR = 5;

/** A game the owner would swap for, on one console or any (no `platform`). Shown on the game page. */
export const swapWishSchema = z.object({
  igdbGameId: z.number().int().positive(),
  platform: platform.optional(),
  gameTitle: z.string().min(1).max(200),
});
export type SwapWish = z.infer<typeof swapWishSchema>;

const listingFieldsSchema = z.object({
  igdbGameId: z.number().int().positive(),
  platform,
  /** The box of an Xbox Series disc also says Xbox One. */
  alsoXboxOne: z.boolean().optional(),
  condition: z.enum(CONDITIONS),
  hasCase: z.boolean(),
  notes: z.string().max(300).default(''),
  isForTrade: z.boolean(),
  isForSale: z.boolean(),
  askingPriceAgorot: z.number().optional(),
  photoPaths: z.array(z.string().min(1)).max(6).default([]),
  /** What the owner wants for it (#173). The server fills in the titles. */
  swapFor: z
    .array(swapWishSchema.omit({ gameTitle: true }))
    .max(MAX_SWAP_FOR)
    .default([]),
  /** Other offers are welcome too. Always so when no game is asked for. */
  openToOffers: z.boolean().default(true),
});

/** For trade, for sale or both; a price only, and always, with a sale. */
function checkTerms(
  listing: Pick<
    z.infer<typeof listingFieldsSchema>,
    'isForTrade' | 'isForSale' | 'askingPriceAgorot'
  >,
  ctx: z.RefinementCtx,
) {
  if (!listing.isForTrade && !listing.isForSale) {
    ctx.addIssue({
      code: 'custom',
      message: 'A listing must be for trade, for sale, or both',
      path: ['isForTrade'],
    });
  }
  if (listing.isForSale) {
    if (
      !isWholeShekelAmount(
        listing.askingPriceAgorot,
        ASKING_PRICE_MIN_AGOROT,
        ASKING_PRICE_MAX_AGOROT,
      )
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Asking price must be whole shekels between ₪10 and ₪1,000',
        path: ['askingPriceAgorot'],
      });
    }
  } else if (listing.askingPriceAgorot !== undefined) {
    ctx.addIssue({
      code: 'custom',
      message: 'Only for-sale listings have a price',
      path: ['askingPriceAgorot'],
    });
  }
}

/** Fields the owner submits when publishing (validated client- and server-side, PRD W2). */
export const listingInputSchema = listingFieldsSchema.superRefine(checkTerms);
export type ListingInput = z.infer<typeof listingInputSchema>;

/**
 * What the app sends to `publishListing` (PRD W2). `locationId` is one of the user's saved addresses (only its area
 * is published). `requestId` becomes the listing's ID, so a repeated tap creates one listing. Photos are added
 * after publishing (#15).
 */
export const publishListingInputSchema = z.object({
  listing: listingInputSchema,
  locationId: id,
  requestId: z.string().regex(/^[A-Za-z0-9]{16,40}$/),
});
export type PublishListingInput = z.input<typeof publishListingInputSchema>;
export type PublishListingResult = { listingId: string };

/** Owner actions on a listing (PRD W6, #17), applied through the listing state machine by `manageListing`. */
export const MANAGE_LISTING_ACTIONS = [
  'pause',
  'resume',
  'remove',
  'closeTraded',
  'closeSold',
] as const;
export type ManageListingAction = (typeof MANAGE_LISTING_ACTIONS)[number];

export const manageListingInputSchema = z
  .object({
    listingId: id,
    action: z.enum(MANAGE_LISTING_ACTIONS),
    /** "Who with?" for Swapped/Sold. */
    closedWith: listingClosedWithSchema.optional(),
  })
  .refine(
    (input) =>
      (input.action === 'closeTraded' || input.action === 'closeSold') ===
      (input.closedWith !== undefined),
    {
      message: 'Swapped/Sold need "who with", other actions must not have it',
      path: ['closedWith'],
    },
  );
export type ManageListingInput = z.infer<typeof manageListingInputSchema>;

/** What the owner can correct in a published listing (#278). Another game or console is another listing. */
export const editListingInputSchema = z.object({
  listingId: id,
  changes: listingFieldsSchema
    .omit({ igdbGameId: true, platform: true, alsoXboxOne: true, photoPaths: true })
    .superRefine(checkTerms),
});
export type EditListingInput = z.input<typeof editListingInputSchema>;

/** Stable `details.reason` values of `editListing`. */
export type EditListingError =
  'invalidInput' | 'notFound' | 'notOwner' | 'notOpen' | 'unknownGame' | 'wrongPlatform';

/** Stable `details.reason` values of `manageListing`. */
export type ManageListingError =
  | 'invalidInput'
  | 'notFound'
  | 'notOwner'
  | 'invalidTransition'
  | 'notForTrade'
  | 'notForSale'
  | 'notInDeal'
  | 'notParticipant';

/** Stable `details.reason` values of `publishListing`. */
export type PublishListingError =
  'invalidInput' | 'unknownGame' | 'wrongPlatform' | 'unknownLocation' | 'profileRequired';

export const listingSchema = z.object({
  userId: uid,
  igdbGameId: z.number().int().positive(),
  platform,
  /** An Xbox Series disc that plays on Xbox One too. */
  alsoXboxOne: z.boolean().optional(),
  gameTitle: z.string().min(1),
  coverImageId: z.string().optional(),
  /** From the catalog when published; listings from before genres existed have none. */
  genres: z.array(z.enum(GENRE_KEYS as [GenreKey, ...GenreKey[]])).default([]),
  condition: z.enum(CONDITIONS),
  hasCase: z.boolean(),
  notes: z.string().max(300),
  isForTrade: z.boolean(),
  isForSale: z.boolean(),
  askingPriceAgorot: z.number().int().optional(),
  /** Games the owner would swap for (#173); listings from before have none and are open to offers. */
  swapFor: z.array(swapWishSchema).max(MAX_SWAP_FOR).default([]),
  openToOffers: z.boolean().default(true),
  photoPaths: z.array(z.string()).max(6),
  hasPhotos: z.boolean(),
  status: z.enum(LISTING_STATUSES),
  location: listingLocationSchema,
  closedWith: listingClosedWithSchema.optional(),
  closedAt: timestampSchema.optional(),
  ...timestamps,
});
export type ListingDoc = z.infer<typeof listingSchema>;

/** Most offers marked for one wanted game; then the oldest mark goes. */
export const MAX_MARKED_OFFERS = 20;

/**
 * `wantlist/{uid}/items/{wantKey}` (PRD W3): a catalog game the user wants, on one console (older consoles' copies
 * that play on it included) or any (no `platform`).
 * Owner only; the matching functions read it server-side.
 */
export const wantlistItemSchema = z.object({
  igdbGameId: z.number().int().positive(),
  platform: platform.optional(),
  gameTitle: z.string().min(1).max(200),
  /** The offers the user tapped for this game (#260): only these show as marked. Matching ignores them. */
  listingIds: z.array(z.string()).max(MAX_MARKED_OFFERS).optional(),
  createdAt: timestampSchema,
});
export type WantlistItem = z.infer<typeof wantlistItemSchema>;

/** A want list item's doc ID: one per game and console ("any" when no console is chosen), so it can't be doubled. */
export function wantKey(igdbGameId: number, platform?: PlatformKey): string {
  return `${igdbGameId}_${platform ?? 'any'}`;
}

/** Most games on one want list (owner, 2027-01-01; checked in the app). */
export const MAX_WANTLIST_ITEMS = 500;

/**
 * `alerts/{uid}/items/{igdbGameId_platform|any}` (PRD W8): "Notify me when it's listed" from an empty search.
 * Always a catalog game (free text would mean scanning every alert on every listing), around the area the user was
 * browsing (area level) within `radiusKm`. Want list items alert too, without a doc here.
 */
export const alertSchema = z.object({
  igdbGameId: z.number().int().positive(),
  platform: platform.optional(),
  gameTitle: z.string().min(1).max(200),
  radiusKm: z.number().int().min(1).max(200),
  /** Area-level centre (the browsing location when the alert was made); none = anywhere in Israel. */
  lat: latitude.optional(),
  lng: longitude.optional(),
  source: z.enum(ALERT_SOURCES),
  createdAt: timestampSchema,
});
export type Alert = z.infer<typeof alertSchema>;

/** Most "Notify me" alerts per user (checked in the app). */
export const MAX_ALERTS = 50;

/**
 * `newForYou/{uid}/items/{listingId}` 🔒 (PRD W8): listings an alert or want list item found, shown on Home under
 * "New for you" (pushed or not: pushes are rate-limited). The owner marks them seen/opened, and can dismiss them.
 */
export const newForYouSchema = z.object({
  listingId: id,
  igdbGameId: z.number().int().positive(),
  platform,
  gameTitle: z.string().min(1),
  areaName: z.string().min(1),
  cityId: cityIdSchema.optional(),
  /** Which alert found it: `a_<alertId>` or `w_<wantlistItemId>`. */
  alertKey: z.string().min(1),
  pushed: z.boolean(),
  createdAt: timestampSchema,
  seenAt: timestampSchema.optional(),
  openedAt: timestampSchema.optional(),
});
export type NewForYou = z.infer<typeof newForYouSchema>;

/**
 * `matches/{userId}/items/{otherUserId}` 🔒 (PRD W3): what the other user has that this user wants, and whether it's
 * mutual. Written only by the matching functions (`computeMatch`); the owner reads it.
 */
export const matchSchema = z.object({
  /** None when only they want something. */
  theirListingIds: z.array(id),
  myListingIds: z.array(id),
  perfect: z.boolean(),
  /** They want a game of mine that's open to trade. Matches from before 2027-01-01 don't say. */
  swap: z.boolean().optional(),
  score: z.number(),
  /** Closest pair of listings between the two; unknown while this user has no active listing. */
  distanceKm: z.number().min(0).optional(),
  updatedAt: timestampSchema,
});
export type MatchDoc = z.infer<typeof matchSchema>;

/** What the app sends to `wantedNearYou` (PRD W3): the browsing location (area level) and the search radius. */
export const wantedNearYouInputSchema = z.object({
  lat: latitude,
  lng: longitude,
  radiusKm: z.number().int().min(1).max(200),
});
export type WantedNearYouInput = z.infer<typeof wantedNearYouInputSchema>;

/** "4 people near you want Zelda": real counts per game the user has listed, most wanted first. */
export type WantedNearYouResult = {
  games: { igdbGameId: number; gameTitle: string; platform: PlatformKey; count: number }[];
};

/** A game the user has (`library/{uid}/games/{libraryKey}`): private until they offer it. */
export const libraryItemSchema = z.object({
  igdbGameId: z.number().int(),
  platform,
  gameTitle: z.string().min(1).max(200),
  coverImageId: z.string().optional(),
  /** 🔒 The conversation of the swap it arrived in. */
  fromDeal: id.optional(),
  createdAt: timestampSchema,
});
export type LibraryItem = z.infer<typeof libraryItemSchema>;
export const libraryKey = (igdbGameId: number, on: PlatformKey) => `${igdbGameId}_${on}`;

/** Most games "Not for me" is remembered for. */
export const MAX_HIDDEN_GAMES = 2000;

/** Quick Match (#181), `quickMatch/{uid}`: the user's consoles, and the games that are not for them. */
export const quickMatchStateSchema = z.object({
  platforms: z.array(platform).max(PLATFORM_KEYS.length).default([]),
  hidden: z.array(z.number().int()).default([]),
});
export type QuickMatchState = z.infer<typeof quickMatchStateSchema>;

/** Games in one round of Quick Match: then it looks for swaps. */
export const QUICK_MATCH_ROUND = 10;

/** What the app sends to `quickMatchGames`. Without a place, nothing is said about people nearby. */
export const quickMatchInputSchema = z.object({
  platforms: z.array(platform).min(1).max(PLATFORM_KEYS.length),
  near: wantedNearYouInputSchema.optional(),
  /** Answered a moment ago, in case it isn't saved yet. */
  answered: z
    .array(z.number().int())
    .max(QUICK_MATCH_ROUND * 2)
    .default([]),
});
export type QuickMatchInput = z.input<typeof quickMatchInputSchema>;

/** Why a game is shown. Real facts only (PRD §1.2). */
export type QuickMatchReason =
  { kind: 'offered' } | { kind: 'wanted' } | { kind: 'like'; title: string } | { kind: 'known' };

export type QuickMatchCard = {
  igdbGameId: number;
  title: string;
  coverImageId?: string;
  /** All its consoles, and the one of the user's it's asked about. */
  platforms: PlatformKey[];
  platform: PlatformKey;
  /** People nearby who offer it, and who want it. */
  offered: number;
  wanted: number;
  reason: QuickMatchReason;
};
export type QuickMatchResult = { cards: QuickMatchCard[] };

export const quickMatchSwapsInputSchema = z.object({ near: wantedNearYouInputSchema.optional() });
export type QuickMatchSwapsInput = z.infer<typeof quickMatchSwapsInputSchema>;

/** A swap both sides may want: a listing the user wants, and the game of theirs its owner wants. */
export type PossibleSwap = {
  listingId: string;
  mine: { igdbGameId: number; platform: PlatformKey; gameTitle: string };
};
export type QuickMatchSwapsResult = { swaps: PossibleSwap[] };

/**
 * `swapPartners` (search filter "Can be swapped for my game"): people with games to trade who want one of the
 * caller's.
 */
export type SwapPartnersResult = { userIds: string[] };

/** Who pays a recorded cash top-up, if any (PRD W5). The amount is whole shekels, at most ₪2,000. */
const cashTopUp = {
  cashAgorot: z.number().refine((value) => isWholeShekelAmount(value, 0, CASH_TOP_UP_MAX_AGOROT), {
    message: 'Cash top-up must be whole shekels between ₪0 and ₪2,000',
  }),
  cashPayerId: uid.optional(),
};

/** What two people agreed on: one per accepted offer, on the offer itself (#326). It counts once both confirmed. */
export const dealSchema = z
  .object({
    status: z.enum(DEAL_STATUSES),
    confirmedBy: z.array(uid).max(2),
    awaitingSince: timestampSchema.optional(),
    /** 🔒 The 2-day "Did the swap happen?" reminder was sent (PRD W6). */
    swapReminderAt: timestampSchema.optional(),
    /** 🔒 Confirmation reminders sent (day 1 and day 3 of waiting). */
    confirmRemindersSent: z.number().int().min(0).max(2).optional(),
    fulfillmentMethod: z.literal('in_person'),
    agreedAt: timestampSchema,
    completedAt: timestampSchema.optional(),
    /** 🔒 Who already rated the other side. Set (empty) when the deal completes: older deals don't have it. */
    ratedBy: z.array(uid).max(2).optional(),
    /** 🔒 What each side received is in their library. Older deals don't have it. */
    inLibrary: z.boolean().optional(),
    /** 🔒 Each side was asked whether to swap on what they got (three weeks later). */
    swapOnAt: timestampSchema.optional(),
    cancelReason: z.string().min(1).max(300).optional(),
  })
  .refine((deal) => new Set(deal.confirmedBy).size === deal.confirmedBy.length, {
    message: 'A participant confirms at most once',
    path: ['confirmedBy'],
  });

/** What each game of an offer looked like when it was sent (🔒): the other side can't read reserved listings. */
const offerItemsSchema = z.record(
  id,
  z.object({
    ownerId: uid,
    igdbGameId: z.number().int().positive(),
    gameTitle: z.string().min(1),
    platform,
    coverImageId: z.string().optional(),
  }),
);

export const OPEN_OFFER_STATES = [
  'pending',
  'agreed',
  'awaiting_confirmation',
  'completed',
] as const;

/** An offer that isn't over, as its conversation keeps it: enough for the inbox and the strip above the chat. */
export const openOfferSchema = z.object({
  fromUid: uid,
  toUid: uid,
  state: z.enum(OPEN_OFFER_STATES),
  /** Who has to do something: answer it, confirm the swap, or rate it once it's completed. */
  waitsFor: z.array(uid).max(2),
  itemsFrom: z.array(id).max(5),
  itemsTo: z.array(id).max(5),
  items: offerItemsSchema,
  ...cashTopUp,
  /** When it got to this state. */
  at: timestampSchema,
});

/** A game they talk about, as it was then: others can't read a listing once it's reserved or closed. */
export const talkedGameSchema = z.object({
  listingId: id,
  igdbGameId: z.number().int().positive(),
  gameTitle: z.string().min(1),
  platform,
  coverImageId: z.string().optional(),
});
export type TalkedGame = z.infer<typeof talkedGameSchema>;

export const conversationSchema = z
  .object({
    participants: z.tuple([uid, uid]),
    openedWith: z.enum(CONVERSATION_OPENERS),
    lastMessageAt: timestampSchema.optional(),
    lastMessagePreview: z.string().max(140).optional(),
    unread: z.record(z.string(), z.number().int().min(0)),
    /** 🔒 The games (listings) they asked about or asked for, newest last. */
    about: z.array(id).default([]),
    /** 🔒 The latest of them, for the inbox while no offer is open. */
    game: talkedGameSchema.optional(),
    /** 🔒 The offers that aren't over, by ID. */
    open: z.record(id, openOfferSchema).default({}),
    ...timestamps,
  })
  .refine((c) => c.participants[0] !== c.participants[1], {
    message: "You can't start a conversation with yourself",
  });

export const messageSchema = z
  .object({
    senderId: z.union([uid, z.literal('system')]),
    type: z.enum(MESSAGE_TYPES),
    text: z.string().min(1).max(2000).optional(),
    offerId: id.optional(),
    /** Photos in Storage (`chatPhotoPath`), in a text message with or without text (#167). */
    photoPaths: z.array(z.string().min(1)).min(1).max(5).optional(),
    /** A file in Storage (`chatFilePath`), in a text message (#167). */
    file: z
      .object({ path: z.string().min(1), name: z.string().min(1), size: z.number().int().min(0) })
      .optional(),
    /** The game a question is about. */
    game: talkedGameSchema.optional(),
    /** System messages: what happened (shown in each reader's language). */
    event: z.string().min(1).max(40).optional(),
    createdAt: timestampSchema,
  })
  .refine((m) => (m.type === 'text' ? Boolean(m.text ?? m.photoPaths ?? m.file) : true), {
    message: 'Text messages need text, photos or a file',
  })
  .refine((m) => (m.type === 'offer' ? m.offerId !== undefined : true), {
    message: 'Offer messages need an offerId',
  });

/** What an offer's sender submits (validated in the callable function, PRD W5). */
export const offerInputSchema = z
  .object({
    itemsFrom: z.array(id).max(5),
    itemsTo: z.array(id).max(5),
    ...cashTopUp,
    note: z.string().max(300).optional(),
  })
  .refine((o) => o.itemsFrom.length + o.itemsTo.length > 0 || o.cashAgorot > 0, {
    message: 'An offer needs at least one game or a cash amount',
  })
  .refine((o) => o.cashAgorot === 0 || o.cashPayerId !== undefined, {
    message: 'A cash top-up needs a payer',
    path: ['cashPayerId'],
  });
export type OfferInput = z.infer<typeof offerInputSchema>;

export const offerSchema = z.object({
  fromUid: uid,
  toUid: uid,
  itemsFrom: z.array(id).max(5),
  itemsTo: z.array(id).max(5),
  /** Both sides' listing IDs together (🔒), to find pending offers that include a listing. */
  listingIds: z.array(id).max(10),
  items: offerItemsSchema,
  ...cashTopUp,
  note: z.string().max(300).optional(),
  status: z.enum(OFFER_STATUSES),
  supersedesOfferId: id.optional(),
  /** 🔒 Once accepted. */
  deal: dealSchema.optional(),
  expiresAt: timestampSchema,
  ...timestamps,
});
export type OfferDoc = z.infer<typeof offerSchema>;
export type ConversationDoc = z.infer<typeof conversationSchema>;
export type DealDoc = z.infer<typeof dealSchema>;
export type OpenOffer = z.infer<typeof openOfferSchema>;
export type MessageDoc = z.infer<typeof messageSchema>;

export const ratingSchema = z.object({
  raterId: uid,
  rateeId: uid,
  stars: z.number().int().min(1).max(5),
  comment: z.string().max(500).optional(),
  createdAt: timestampSchema,
});

export const reportSchema = z.object({
  reporterId: uid,
  targetType: z.enum(REPORT_TARGETS),
  targetId: id,
  reason: z.enum(REPORT_REASONS),
  details: z.string().max(1000).optional(),
  createdAt: timestampSchema,
});

/** What the app sends to `submitReport` (PRD W9): a reason, and details when the reporter adds them. */
export const reportInputSchema = z.object({
  targetType: z.enum(REPORT_TARGETS),
  targetId: id,
  reason: z.enum(REPORT_REASONS),
  details: z.string().trim().max(1000).optional(),
});
export type ReportInput = z.infer<typeof reportInputSchema>;

/** A reported message's target ID (doc IDs can't contain "/"). */
export const messageTargetId = (conversationId: string, messageId: string) =>
  `${conversationId}~${messageId}`;
export function parseMessageTargetId(targetId: string): {
  conversationId: string;
  messageId: string | null;
} {
  const [conversationId = '', messageId] = targetId.split('~');
  return { conversationId, messageId: messageId ?? null };
}

/** A reported deal's target ID: the offer it came from, in its conversation. */
export const dealTargetId = messageTargetId;

/** Block or unblock a user (PRD W9, #37). */
export const setBlockedInputSchema = z.object({ userId: id, blocked: z.boolean() });
export type SetBlockedInput = z.infer<typeof setBlockedInputSchema>;
export const MAX_BLOCKED_USERS = 500;

/** Most reports one user can send in 24 hours (PRD §12: callables are rate-limited per user). */
export const REPORTS_PER_DAY = 10;

/** Stable `details.reason` values of `submitReport`. */
export type SubmitReportError =
  'signInRequired' | 'invalidInput' | 'notFound' | 'ownTarget' | 'rateLimited';

/** `config/app`: public app settings. */
export const appConfigSchema = z.object({
  minAppVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
  launchRegions: z.array(z.string()).optional(),
});

/** `config/limits`: tunable limits (PRD W5, W6, W8, §12). */
export const limitsConfigSchema = z.object({
  offerExpiryHours: z.number().int().min(1),
  dealConfirmationDays: z.number().int().min(1),
  alertPushesPerDay: z.number().int().min(0),
  alertCooldownHours: z.number().int().min(0),
  newAccountConversationsPerDay: z.number().int().min(1),
});
