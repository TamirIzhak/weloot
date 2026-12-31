import { useAuth } from '@/features/auth/AuthProvider';
import { useMyConversations } from '@/features/offers/offersApi';

import { totalUnread, waitingFor } from './groups';

/**
 * For the Inbox tab: unread messages, and whether an offer or a swap waits for the user: until they answer, also once
 * they read it (owner, 2026-12-31). Nothing for guests.
 */
export function useInboxBadge(): { unread: number; waiting: boolean } {
  const auth = useAuth();
  const me = auth.status === 'signedIn' ? auth.user.uid : undefined;
  const conversations = useMyConversations(me);
  if (!me || !conversations) return { unread: 0, waiting: false };
  return {
    unread: totalUnread(conversations, me),
    waiting: waitingFor(conversations, me).length > 0,
  };
}
