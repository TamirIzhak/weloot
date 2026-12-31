import { waitingKey } from '@/features/news/news';
import type { Conversation } from '@/features/offers/offersApi';

export const INBOX_GROUPS = ['needsAction', 'activeDeals', 'chats', 'completed'] as const;
export type InboxGroup = (typeof INBOX_GROUPS)[number];

const OPEN_DEAL = new Set(['agreed', 'awaiting_confirmation']);
const FINISHED_DEAL = new Set(['completed', 'unconfirmed', 'disputed']);

/** How long a finished swap asks for its rating before it joins the other finished ones. */
export const RATING_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

/** What a conversation waits for from me, most urgent first. Each has its text under `inbox.line`. */
const ACTIONS = ['answerOffer', 'confirmSwap', 'rateSwap'] as const;
export type InboxAction = (typeof ACTIONS)[number];

export function actionFor(
  conversation: Conversation,
  me: string,
  now = Date.now(),
): InboxAction | null {
  const deal = conversation.deal;
  if (conversation.pendingOfferTo === me) return 'answerOffer';
  if (deal?.status === 'awaiting_confirmation' && !deal.confirmedBy.includes(me))
    return 'confirmSwap';
  if (
    deal?.status === 'completed' &&
    deal.ratedBy &&
    !deal.ratedBy.includes(me) &&
    deal.completedAt &&
    now - deal.completedAt.toMillis() < RATING_DAYS * DAY_MS
  )
    return 'rateSwap';
  return null;
}

/**
 * Which inbox group a conversation belongs to (PRD §9-B4): an offer to answer, a swap to confirm or a finished swap to
 * rate needs action; open deals next; finished deals last; everything else is a chat.
 */
export function groupOf(conversation: Conversation, me: string): InboxGroup {
  const deal = conversation.deal;
  if (actionFor(conversation, me)) return 'needsAction';
  if (deal && OPEN_DEAL.has(deal.status)) return 'activeDeals';
  if (deal && FINISHED_DEAL.has(deal.status)) return 'completed';
  return 'chats';
}

/** Conversations that wait for me: offers first, then swaps to confirm, then ratings. */
export function waitingFor(conversations: readonly Conversation[], me: string): Conversation[] {
  return ACTIONS.flatMap((action) => conversations.filter((c) => actionFor(c, me) === action));
}

/** Conversations by group, each most recently active first (the order they arrive in), what waits for me by urgency. */
export function groupConversations(
  conversations: readonly Conversation[],
  me: string,
): { group: InboxGroup; data: Conversation[] }[] {
  const byGroup = new Map<InboxGroup, Conversation[]>(INBOX_GROUPS.map((g) => [g, []]));
  for (const conversation of conversations)
    byGroup.get(groupOf(conversation, me))?.push(conversation);
  byGroup.set('needsAction', waitingFor(conversations, me));
  return INBOX_GROUPS.flatMap((group) => {
    const data = byGroup.get(group) ?? [];
    return data.length > 0 ? [{ group, data }] : [];
  });
}

/** Unread messages across all conversations (the Inbox tab badge). */
export function totalUnread(conversations: readonly Conversation[], me: string): number {
  return conversations.reduce((sum, c) => sum + (c.unread[me] ?? 0), 0);
}

/** It waits for me, and I haven't opened it since it does: it gets a dot. */
export function unnoticed(
  conversation: Conversation,
  me: string,
  noticed: readonly string[] | undefined,
): boolean {
  const action = actionFor(conversation, me);
  return action !== null && !noticed?.includes(waitingKey(conversation.id, action));
}
