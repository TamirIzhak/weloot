import {
  FieldValue,
  Timestamp,
  type DocumentReference,
  type DocumentSnapshot,
  type Firestore,
  type Transaction,
} from 'firebase-admin/firestore';
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';

import {
  ABOUT_MAX,
  chatFilePath,
  chatPhotoPath,
  conversationIdFor,
  limitsConfigSchema,
  listingMachine,
  markReadInputSchema,
  OFFER_EXPIRY_HOURS,
  offerMachine,
  PENDING_OFFERS_MAX,
  respondToOfferInputSchema,
  sendMessageInputSchema,
  sendOfferInputSchema,
  startConversationInputSchema,
  type ConversationError,
  type ListingStatus,
  type OfferInput,
  type OfferItem,
  type OfferStatus,
  type StartConversationResult,
  type SystemEvent,
  type TalkedGame,
} from '@weloot/shared';

import { requireTrader } from '../auth/requireTrader';

import { dropOld, keepOpen, type OfferData, type OpenOffer } from './openOffers';

// Conversations, offers and deals (PRD W5, #23). Clients never write these docs (Security Rules); every change goes
// through these callables and the offer / listing state machines, in transactions that re-read what they check.

type Deps = { db: Firestore; now?: () => Date };
type Code = 'invalid-argument' | 'not-found' | 'permission-denied' | 'failed-precondition';

function fail(code: Code, reason: ConversationError): never {
  throw new HttpsError(code, `Conversation action failed: ${reason}`, { reason });
}

type Conversation = {
  participants: [string, string];
  about?: string[];
  open?: Record<string, OpenOffer>;
  safetyTipsAt?: Timestamp;
};

const conversations = (db: Firestore) => db.collection('conversations');

function conversationOf(snapshot: DocumentSnapshot): Conversation {
  if (!snapshot.exists) fail('not-found', 'notFound');
  return snapshot.data() as Conversation;
}

function otherParticipant(conversation: Conversation, uid: string): string {
  if (!conversation.participants.includes(uid)) fail('permission-denied', 'notParticipant');
  return conversation.participants[0] === uid
    ? conversation.participants[1]
    : conversation.participants[0];
}

/** Blocking either way stops conversations, messages and offers (PRD W9). */
async function assertNotBlocked(db: Firestore, a: string, b: string): Promise<void> {
  const [aSettings, bSettings] = await Promise.all(
    [a, b].map((uid) =>
      db.collection('users').doc(uid).collection('private').doc('settings').get(),
    ),
  );
  const blocks = (s: DocumentSnapshot, other: string) =>
    ((s.get('blockedUserIds') as string[] | undefined) ?? []).includes(other);
  if (aSettings && bSettings && (blocks(aSettings, b) || blocks(bSettings, a))) {
    fail('permission-denied', 'blocked');
  }
}

async function offerExpiryHours(db: Firestore): Promise<number> {
  const parsed = limitsConfigSchema
    .partial()
    .safeParse((await db.doc('config/limits').get()).data() ?? {});
  return (parsed.success ? parsed.data.offerExpiryHours : undefined) ?? OFFER_EXPIRY_HOURS;
}

type NewMessage = {
  senderId: string;
  type: 'text' | 'offer' | 'system' | 'safety_tips';
  text?: string;
  photoPaths?: string[];
  file?: { path: string; name: string; size: number };
  offerId?: string;
  game?: TalkedGame;
  event?: SystemEvent;
};

/** A message in one line, for the inbox and notifications: photos are a camera sign, a file its name. */
export const messagePreview = (message: {
  text?: string;
  photoPaths?: readonly string[];
  file?: { name: string };
}) =>
  [
    message.photoPaths ? '📷' : '',
    message.file ? `📎 ${message.file.name}` : '',
    message.text ?? '',
  ]
    .filter(Boolean)
    .join(' ');

/** Appends a message and updates the conversation's preview, time and the recipients' unread counts. */
function writeMessage(
  tx: Transaction,
  conversationRef: DocumentReference,
  message: NewMessage,
  now: Timestamp,
  notify: readonly string[],
) {
  tx.set(conversationRef.collection('messages').doc(), { ...message, createdAt: now });
  const update: Record<string, unknown> = { lastMessageAt: now, updatedAt: now };
  if (message.type === 'text') {
    update.lastMessagePreview = messagePreview(message).slice(0, 140);
  }
  for (const uid of notify) update[`unread.${uid}`] = FieldValue.increment(1);
  tx.update(conversationRef, update);
}

/** The games they talk about, the latest last. */
function talkAbout(
  tx: Transaction,
  conversationRef: DocumentReference,
  conversation: Conversation | null,
  listingIds: readonly string[],
  game: TalkedGame,
) {
  const before = (conversation?.about ?? []).filter((id) => !listingIds.includes(id));
  tx.update(conversationRef, { about: [...before, ...listingIds].slice(-ABOUT_MAX), game });
}

export type ListingData = {
  userId: string;
  status: ListingStatus;
  igdbGameId: number;
  gameTitle: string;
  platform: OfferItem['platform'];
  coverImageId?: string;
  isForSale: boolean;
};

/** Reads an offer's listings (in a transaction): each must be active and belong to the right side. */
async function readOfferItems(
  tx: Transaction,
  db: Firestore,
  offer: OfferInput,
  fromUid: string,
  toUid: string,
) {
  const ids = [...offer.itemsFrom, ...offer.itemsTo];
  // Cash alone isn't a swap: at least one game, each once.
  if (ids.length === 0 || new Set(ids).size !== ids.length)
    fail('invalid-argument', 'invalidInput');
  const snapshots = await Promise.all(ids.map((id) => tx.get(db.collection('listings').doc(id))));
  const listings = new Map<string, ListingData>();
  snapshots.forEach((snapshot, i) => {
    const id = ids[i] as string;
    if (!snapshot.exists) fail('failed-precondition', 'listingUnavailable');
    const data = snapshot.data() as ListingData;
    if (data.status !== 'active') fail('failed-precondition', 'listingUnavailable');
    listings.set(id, data);
  });
  for (const id of offer.itemsFrom) {
    if (listings.get(id)?.userId !== fromUid) fail('permission-denied', 'itemNotYours');
  }
  for (const id of offer.itemsTo) {
    if (listings.get(id)?.userId !== toUid) fail('invalid-argument', 'itemNotTheirs');
  }
  // Cash for games only buys games that are for sale (PRD W5: cash-only offers for For Sale listings).
  const forSale = (list: string[]) => list.every((id) => listings.get(id)?.isForSale === true);
  if (offer.itemsFrom.length === 0 && !forSale(offer.itemsTo))
    fail('failed-precondition', 'notForSale');
  if (offer.itemsTo.length === 0 && !forSale(offer.itemsFrom))
    fail('failed-precondition', 'notForSale');
  if (offer.cashAgorot > 0 && offer.cashPayerId !== fromUid && offer.cashPayerId !== toUid) {
    fail('invalid-argument', 'cashPayer');
  }
  const items: Record<string, OfferItem> = {};
  for (const [id, l] of listings) items[id] = itemOf(l);
  return { items, listingIds: ids };
}

/** What an offer or a question shows of a game. */
export const itemOf = (l: ListingData): OfferItem => ({
  ownerId: l.userId,
  igdbGameId: l.igdbGameId,
  gameTitle: l.gameTitle,
  platform: l.platform,
  ...(l.coverImageId ? { coverImageId: l.coverImageId } : {}),
});

export const talkedGame = (
  listingId: string,
  { igdbGameId, gameTitle, platform, coverImageId }: OfferItem,
): TalkedGame => ({
  listingId,
  igdbGameId,
  gameTitle,
  platform,
  ...(coverImageId ? { coverImageId } : {}),
});

type PendingOffer = { ref: DocumentReference; offer: OfferData };

const sameGames = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id) => b.includes(id));

/**
 * The pending offer a new one replaces: the one it counters, or one about exactly the same games (then only the cash
 * or the note is new). Any other offer stays open next to it.
 */
async function replacedOffer(
  tx: Transaction,
  conversationRef: DocumentReference,
  conversation: Conversation | null,
  listingIds: readonly string[],
  uid: string,
  counterOf?: string,
): Promise<PendingOffer | null> {
  const id =
    counterOf ??
    Object.entries(conversation?.open ?? {}).find(
      ([, o]) => o.state === 'pending' && sameGames([...o.itemsFrom, ...o.itemsTo], listingIds),
    )?.[0];
  if (!id) return null;
  const ref = conversationRef.collection('offers').doc(id);
  const offer = (await tx.get(ref)).data() as OfferData | undefined;
  if (counterOf && offer?.toUid !== uid) fail('permission-denied', 'notRecipient');
  if (offer?.status !== 'pending') {
    if (counterOf) fail('failed-precondition', 'offerNotPending');
    return null;
  }
  return { ref, offer };
}

/** Writes a new offer (and its chat card) next to the open ones; `previous` is superseded (PRD W5). */
function writeOffer(
  tx: Transaction,
  conversationRef: DocumentReference,
  args: {
    fromUid: string;
    toUid: string;
    offer: OfferInput;
    items: Record<string, OfferItem>;
    listingIds: string[];
    conversation: Conversation | null;
    previous: PendingOffer | null;
    now: Timestamp;
    expiryHours: number;
  },
): string {
  const ref = conversationRef.collection('offers').doc();
  const { offer, now, conversation, previous } = args;
  const waiting = Object.values(conversation?.open ?? {}).filter(
    (o) => o.state === 'pending' && o.fromUid === args.fromUid,
  );
  if (!previous && waiting.length >= PENDING_OFFERS_MAX)
    fail('failed-precondition', 'tooManyOffers');
  if (previous) {
    const status = offerMachine.transition('pending', 'counter');
    tx.update(previous.ref, { status, updatedAt: now });
    keepOpen(tx, conversationRef, previous.ref.id, { ...previous.offer, status }, now);
  }
  dropOld(tx, conversationRef, conversation?.open, now);
  const written: OfferData & Record<string, unknown> = {
    fromUid: args.fromUid,
    toUid: args.toUid,
    itemsFrom: offer.itemsFrom,
    itemsTo: offer.itemsTo,
    listingIds: args.listingIds,
    items: args.items,
    cashAgorot: offer.cashAgorot,
    ...(offer.cashAgorot > 0 && offer.cashPayerId ? { cashPayerId: offer.cashPayerId } : {}),
    ...(offer.note?.trim() ? { note: offer.note.trim() } : {}),
    status: 'pending',
    ...(previous ? { supersedesOfferId: previous.ref.id } : {}),
    expiresAt: Timestamp.fromMillis(now.toMillis() + args.expiryHours * 3_600_000),
    createdAt: now,
    updatedAt: now,
  };
  tx.set(ref, written);
  keepOpen(tx, conversationRef, ref.id, written, now);
  const asked = offer.itemsTo.length > 0 ? offer.itemsTo : offer.itemsFrom;
  const listingId = asked[0] as string;
  const game = talkedGame(listingId, args.items[listingId] as OfferItem);
  talkAbout(tx, conversationRef, conversation, asked, game);
  writeMessage(
    tx,
    conversationRef,
    { senderId: args.fromUid, type: 'offer', offerId: ref.id },
    now,
    [args.toUid],
  );
  return ref.id;
}

/**
 * "Make an offer" / "Ask a question" on a game page (PRD W5). Two people have one conversation (#326): another offer
 * or question, about any game, is added to it. Needs a verified phone.
 */
export async function handleStartConversation(
  auth: CallableRequest['auth'],
  data: unknown,
  deps: Deps,
): Promise<StartConversationResult> {
  const uid = requireTrader(auth);
  const parsed = startConversationInputSchema.safeParse(data);
  if (!parsed.success) fail('invalid-argument', 'invalidInput');
  const input = parsed.data;
  const { db } = deps;

  const listingRef = db.collection('listings').doc(input.listingId);
  const listingSnap = await listingRef.get();
  if (!listingSnap.exists) fail('failed-precondition', 'listingUnavailable');
  const ownerId = listingSnap.get('userId') as string;
  if (ownerId === uid) fail('failed-precondition', 'ownListing');
  await assertNotBlocked(db, uid, ownerId);
  const expiryHours = input.opener === 'offer' ? await offerExpiryHours(db) : 0;

  const conversationId = conversationIdFor(ownerId, uid);
  const conversationRef = conversations(db).doc(conversationId);
  return db.runTransaction(async (tx) => {
    const [listing, existing] = await Promise.all([tx.get(listingRef), tx.get(conversationRef)]);
    if (listing.get('status') !== 'active') fail('failed-precondition', 'listingUnavailable');
    const conversation = existing.exists ? (existing.data() as Conversation) : null;
    const items =
      input.opener === 'offer' ? await readOfferItems(tx, db, input.offer, uid, ownerId) : null;
    const previous = items
      ? await replacedOffer(tx, conversationRef, conversation, items.listingIds, uid)
      : null;

    const now = Timestamp.fromDate(deps.now?.() ?? new Date());
    if (!conversation) {
      tx.set(conversationRef, {
        participants: [ownerId, uid],
        openedWith: input.opener,
        about: [],
        open: {},
        unread: { [ownerId]: 0, [uid]: 0 },
        createdAt: now,
        updatedAt: now,
      });
    }
    if (input.opener === 'question') {
      const game = talkedGame(input.listingId, itemOf(listing.data() as ListingData));
      writeMessage(
        tx,
        conversationRef,
        {
          senderId: uid,
          type: 'text',
          text: input.text,
          game,
        },
        now,
        [ownerId],
      );
      talkAbout(tx, conversationRef, conversation, [input.listingId], game);
    } else if (items) {
      writeOffer(tx, conversationRef, {
        fromUid: uid,
        toUid: ownerId,
        offer: input.offer,
        ...items,
        conversation,
        previous,
        now,
        expiryHours,
      });
    }
    return { conversationId, created: !conversation };
  });
}

/** A chat message (PRD W5). Participants only; blocked users can't message each other. */
export async function handleSendMessage(
  auth: CallableRequest['auth'],
  data: unknown,
  /** `fileSize` in bytes; null when there's no such file. */
  deps: Deps & { fileSize(path: string): Promise<number | null> },
): Promise<{ ok: true }> {
  const uid = requireTrader(auth);
  const parsed = sendMessageInputSchema.safeParse(data);
  if (!parsed.success) fail('invalid-argument', 'invalidInput');
  const { db } = deps;
  const ref = conversations(db).doc(parsed.data.conversationId);
  const other = otherParticipant(conversationOf(await ref.get()), uid);
  await assertNotBlocked(db, uid, other);
  const { conversationId, text, photoIds, file } = parsed.data;
  // The paths are built here, so a message can only show its sender's own uploads to this conversation.
  const photoPaths = photoIds?.map((photoId) => chatPhotoPath(conversationId, uid, photoId));
  const photoSizes = await Promise.all((photoPaths ?? []).map((path) => deps.fileSize(path)));
  if (photoSizes.includes(null)) fail('invalid-argument', 'invalidInput');
  const filePath = file ? chatFilePath(conversationId, uid, file.id) : null;
  const size = filePath ? await deps.fileSize(filePath) : null;
  if (filePath && size === null) fail('invalid-argument', 'invalidInput');
  await db.runTransaction(async (tx) => {
    otherParticipant(conversationOf(await tx.get(ref)), uid);
    const now = Timestamp.fromDate(deps.now?.() ?? new Date());
    const message = {
      senderId: uid,
      type: 'text' as const,
      ...(text ? { text } : {}),
      ...(photoPaths ? { photoPaths } : {}),
      ...(file && filePath && size !== null
        ? { file: { path: filePath, name: file.name, size } }
        : {}),
    };
    writeMessage(tx, ref, message, now, [other]);
  });
  return { ok: true };
}

/** An offer (or a counter-offer) from either participant, at any time (PRD W5). */
export async function handleSendOffer(
  auth: CallableRequest['auth'],
  data: unknown,
  deps: Deps,
): Promise<{ offerId: string }> {
  const uid = requireTrader(auth);
  const parsed = sendOfferInputSchema.safeParse(data);
  if (!parsed.success) fail('invalid-argument', 'invalidInput');
  const { db } = deps;
  const ref = conversations(db).doc(parsed.data.conversationId);
  const other = otherParticipant(conversationOf(await ref.get()), uid);
  await assertNotBlocked(db, uid, other);
  const expiryHours = await offerExpiryHours(db);
  return db.runTransaction(async (tx) => {
    const conversation = conversationOf(await tx.get(ref));
    otherParticipant(conversation, uid);
    const items = await readOfferItems(tx, db, parsed.data.offer, uid, other);
    const previous = await replacedOffer(
      tx,
      ref,
      conversation,
      items.listingIds,
      uid,
      parsed.data.counterOf,
    );
    const now = Timestamp.fromDate(deps.now?.() ?? new Date());
    const offerId = writeOffer(tx, ref, {
      fromUid: uid,
      toUid: other,
      offer: parsed.data.offer,
      ...items,
      conversation,
      previous,
      now,
      expiryHours,
    });
    return { offerId };
  });
}

/**
 * Accept / decline (the recipient) or withdraw (the sender) a pending offer (PRD W5). Accepting reserves every listing
 * in it and makes it a deal; other pending offers that include those listings are then declined by
 * `invalidateOffersFor` (listing trigger).
 */
export async function handleRespondToOffer(
  auth: CallableRequest['auth'],
  data: unknown,
  deps: Deps,
): Promise<{ status: OfferStatus }> {
  const uid = requireTrader(auth);
  const parsed = respondToOfferInputSchema.safeParse(data);
  if (!parsed.success) fail('invalid-argument', 'invalidInput');
  const { conversationId, offerId, action } = parsed.data;
  const { db } = deps;
  const ref = conversations(db).doc(conversationId);
  const offerRef = ref.collection('offers').doc(offerId);

  return db.runTransaction(async (tx) => {
    const conversation = conversationOf(await tx.get(ref));
    const other = otherParticipant(conversation, uid);
    const offerSnap = await tx.get(offerRef);
    if (!offerSnap.exists) fail('not-found', 'notFound');
    const offer = offerSnap.data() as OfferData;
    if (offer.status !== 'pending') fail('failed-precondition', 'offerNotPending');
    const now = Timestamp.fromDate(deps.now?.() ?? new Date());

    if (action === 'withdraw' || action === 'decline') {
      if (action === 'withdraw' && offer.fromUid !== uid) fail('permission-denied', 'notSender');
      if (action === 'decline' && offer.toUid !== uid) fail('permission-denied', 'notRecipient');
      const status = offerMachine.transition('pending', action);
      tx.update(offerRef, { status, updatedAt: now });
      keepOpen(tx, ref, offerId, { ...offer, status }, now);
      const event = action === 'withdraw' ? 'offer_withdrawn' : 'offer_declined';
      writeMessage(tx, ref, { senderId: 'system', type: 'system', event, offerId }, now, [other]);
      return { status };
    }

    // Accept: before it expires, with every game still active.
    if (offer.toUid !== uid) fail('permission-denied', 'notRecipient');
    if (offer.expiresAt.toMillis() <= now.toMillis()) fail('failed-precondition', 'offerExpired');
    const listingRefs = offer.listingIds.map((id) => db.collection('listings').doc(id));
    const listings = await Promise.all(listingRefs.map((r) => tx.get(r)));
    for (const listing of listings) {
      if (!listing.exists || listing.get('status') !== 'active') {
        fail('failed-precondition', 'listingUnavailable');
      }
    }
    const status = offerMachine.transition('pending', 'accept');
    const deal = {
      status: 'agreed' as const,
      confirmedBy: [],
      fulfillmentMethod: 'in_person',
      agreedAt: now,
    };
    tx.update(offerRef, { status, deal, updatedAt: now });
    keepOpen(tx, ref, offerId, { ...offer, status, deal }, now);
    listings.forEach((listing, i) => {
      tx.update(listingRefs[i] as DocumentReference, {
        status: listingMachine.transition(listing.get('status') as ListingStatus, 'reserve'),
        updatedAt: now,
      });
    });
    writeMessage(
      tx,
      ref,
      { senderId: 'system', type: 'system', event: 'offer_accepted', offerId },
      now,
      [other],
    );
    // The safety tips card, once per chat (PRD W6); a millisecond later so it always shows after the acceptance.
    if (!conversation.safetyTipsAt) {
      tx.update(ref, { safetyTipsAt: now });
      writeMessage(
        tx,
        ref,
        { senderId: 'system', type: 'safety_tips' },
        Timestamp.fromMillis(now.toMillis() + 1),
        [],
      );
    }
    return { status };
  });
}

/** Opening a conversation clears the reader's unread count. */
export async function handleMarkRead(
  auth: CallableRequest['auth'],
  data: unknown,
  deps: Deps,
): Promise<{ ok: true }> {
  if (!auth) throw new HttpsError('unauthenticated', 'Sign in first', { reason: 'signInRequired' });
  const parsed = markReadInputSchema.safeParse(data);
  if (!parsed.success) fail('invalid-argument', 'invalidInput');
  const ref = conversations(deps.db).doc(parsed.data.conversationId);
  await deps.db.runTransaction(async (tx) => {
    otherParticipant(conversationOf(await tx.get(ref)), auth.uid);
    tx.update(ref, { [`unread.${auth.uid}`]: 0 });
  });
  return { ok: true };
}

/** Moves one pending offer to a final state with a system message, if it's still pending. */
async function closeOffer(
  db: Firestore,
  offerRef: DocumentReference,
  event: 'expire' | 'invalidate',
  now: Timestamp,
): Promise<boolean> {
  const conversationRef = offerRef.parent.parent;
  if (!conversationRef) return false;
  return db.runTransaction(async (tx) => {
    const [offer, conversation] = await Promise.all([tx.get(offerRef), tx.get(conversationRef)]);
    if (offer.get('status') !== 'pending' || !conversation.exists) return false;
    const status = offerMachine.transition('pending', event);
    tx.update(offerRef, { status, updatedAt: now });
    keepOpen(tx, conversationRef, offerRef.id, { ...(offer.data() as OfferData), status }, now);
    const participants = (conversation.get('participants') as string[] | undefined) ?? [];
    writeMessage(
      tx,
      conversationRef,
      {
        senderId: 'system',
        type: 'system',
        event: event === 'expire' ? 'offer_expired' : 'offer_invalidated',
        offerId: offerRef.id,
      },
      now,
      participants,
    );
    return true;
  });
}

/** Scheduled: pending offers past their 72 h (PRD W5). */
export async function expireOffers(db: Firestore, now = new Date()): Promise<number> {
  const due = await db
    .collectionGroup('offers')
    .where('status', '==', 'pending')
    .where('expiresAt', '<=', Timestamp.fromDate(now))
    .limit(500)
    .get();
  let count = 0;
  for (const offer of due.docs) {
    if (await closeOffer(db, offer.ref, 'expire', Timestamp.fromDate(now))) count++;
  }
  return count;
}

const GONE: readonly unknown[] = ['reserved', 'traded', 'sold', 'removed'];

/**
 * Listing trigger: once a listing is reserved by a deal, closed or removed, pending offers that include it can't
 * happen; they're declined with a system message (PRD W5: "auto-declined").
 */
export async function invalidateOffersFor(
  db: Firestore,
  listingId: string,
  before: unknown,
  after: unknown,
  now = new Date(),
): Promise<number> {
  const statusOf = (d: unknown) => (d as { status?: unknown } | undefined)?.status;
  const gone = after === undefined || GONE.includes(statusOf(after));
  if (!gone || statusOf(before) === statusOf(after)) return 0;
  const pending = await db
    .collectionGroup('offers')
    .where('listingIds', 'array-contains', listingId)
    .where('status', '==', 'pending')
    .get();
  let count = 0;
  for (const offer of pending.docs) {
    if (await closeOffer(db, offer.ref, 'invalidate', Timestamp.fromDate(now))) count++;
  }
  return count;
}
