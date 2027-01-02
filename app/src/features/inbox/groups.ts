import type { Conversation } from '@/features/offers/offersApi';
import { MY_TURN, openOffers, type Stage } from '@/features/offers/stage';

export const INBOX_GROUPS = ['needsAction', 'activeDeals', 'chats'] as const;
export type InboxGroup = (typeof INBOX_GROUPS)[number];

/** What a conversation waits for from me, most urgent first, and how many offers do. */
export function actionFor(
  conversation: Conversation,
  me: string,
  now = Date.now(),
): { stage: Stage; count: number } | null {
  const open = openOffers(conversation, me, now);
  const stage = open[0]?.stage;
  if (!stage || !MY_TURN.has(stage)) return null;
  return { stage, count: open.filter((o) => o.stage === stage).length };
}

/**
 * Which inbox group a conversation belongs to (PRD §9-B4): an offer to answer, a swap to confirm or a finished swap to
 * rate needs action; open deals next; everything else is a chat.
 */
export function groupOf(conversation: Conversation, me: string): InboxGroup {
  const open = openOffers(conversation, me);
  if (open.some((o) => MY_TURN.has(o.stage))) return 'needsAction';
  return open.some((o) => o.stage === 'deal' || o.stage === 'waiting') ? 'activeDeals' : 'chats';
}

/** Conversations that wait for me: offers first, then swaps to confirm, then ratings. */
export function waitingFor(conversations: readonly Conversation[], me: string): Conversation[] {
  const urgent = conversations.flatMap((c) => {
    const action = actionFor(c, me);
    return action ? [{ c, rank: [...MY_TURN].indexOf(action.stage) }] : [];
  });
  return urgent.sort((a, b) => a.rank - b.rank).map(({ c }) => c);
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
