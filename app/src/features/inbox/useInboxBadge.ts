import { useAuth } from '@/features/auth/AuthProvider';
import { useNews } from '@/features/news/news';
import { useMyConversations } from '@/features/offers/offersApi';

import { totalUnread, unnoticed } from './groups';

/** For the Inbox tab: unread messages, and whether an offer or swap waits that wasn't opened yet. Nothing for guests. */
export function useInboxBadge(): { unread: number; waiting: boolean } {
  const auth = useAuth();
  const me = auth.status === 'signedIn' ? auth.user.uid : undefined;
  const conversations = useMyConversations(me);
  const ready = useNews((s) => s.ready);
  const noticed = useNews((s) => (me ? s.noticed[me]?.waiting : undefined));
  if (!me || !conversations) return { unread: 0, waiting: false };
  return {
    unread: totalUnread(conversations, me),
    waiting: ready && conversations.some((c) => unnoticed(c, me, noticed)),
  };
}
