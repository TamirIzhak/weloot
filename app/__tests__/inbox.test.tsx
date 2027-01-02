import { RATING_DAYS, type OpenOffer } from '@weloot/shared';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { groupConversations, groupOf, totalUnread, waitingFor } from '@/features/inbox/groups';
import { InboxScreen } from '@/features/inbox/InboxScreen';
import type { Conversation } from '@/features/offers/offersApi';
import { TabBarVisibilityProvider } from '@/navigation/TabBarVisibility';

const mockPush = jest.fn();
let mockConversations: Conversation[] | null = [];

const mockNavigate = jest.fn();
let mockPerfect: unknown[] = [];
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, navigate: mockNavigate }),
}));
jest.mock('@/features/home/feeds', () => ({
  useMatchFeed: (_kind: string, max: number) => mockPerfect.slice(0, max),
}));
jest.mock('@/features/wantlist/useCovers', () => ({ useCovers: () => ({}) }));
jest.mock('@/features/offers/offersApi', () => ({ useMyConversations: () => mockConversations }));
jest.mock('@/features/profile/usePublicProfile', () => ({
  usePublicProfile: (uid: string) => ({ status: 'ready', profile: { username: `user_${uid}` } }),
}));

const at = (ms: number) => ({ toMillis: () => ms });
const DAY = 24 * 60 * 60 * 1000;
/** An open offer between me and `them`: who it waits for, and how long ago it got there. */
const open = (
  them: string,
  state: OpenOffer['state'],
  waitsFor: string[],
  extra: Partial<OpenOffer> = {},
) =>
  ({
    fromUid: them,
    toUid: 'me',
    state,
    waitsFor,
    itemsFrom: ['theirs'],
    itemsTo: ['mine'],
    items: {
      theirs: { ownerId: them, igdbGameId: 1, gameTitle: `Game of ${them}`, platform: 'ps5' },
      mine: { ownerId: 'me', igdbGameId: 2, gameTitle: 'My Game', platform: 'ps5' },
    },
    cashAgorot: 0,
    at: at(Date.now() - DAY),
    ...extra,
  }) as OpenOffer;
const offers = (...list: OpenOffer[]) => ({
  open: Object.fromEntries(list.map((o, n) => [`o${n}`, o])),
});
function conversation(id: string, overrides: Partial<Conversation> = {}): Conversation {
  return {
    id,
    participants: ['me', id],
    openedWith: 'question',
    unread: { me: 0 },
    about: [],
    open: {},
    createdAt: at(1),
    updatedAt: at(1),
    ...overrides,
  } as Conversation;
}

const ALL = [
  conversation('offerer', {
    unread: { me: 2 },
    ...offers(
      open('offerer', 'pending', ['me']),
      open('offerer', 'pending', ['me']),
      open('offerer', 'agreed', []),
      open('offerer', 'agreed', []),
    ),
  }),
  conversation('waiting', offers(open('waiting', 'pending', ['waiting']))),
  conversation('asker', offers(open('asker', 'awaiting_confirmation', ['me']))),
  conversation('dealer', {
    ...offers(open('dealer', 'agreed', [])),
    lastMessagePreview: 'See you at 6',
  }),
  conversation('confirmed', offers(open('confirmed', 'awaiting_confirmation', ['confirmed']))),
  conversation('talker', {
    unread: { me: 1 },
    game: { listingId: 'x', igdbGameId: 9, gameTitle: 'Talked About', platform: 'ps5' },
  }),
];

beforeEach(() => {
  mockPerfect = [];
  jest.clearAllMocks();
  mockConversations = ALL;
});

describe('inbox groups', () => {
  it('puts offers to answer and swaps to confirm first, then deals, then chats', () => {
    expect(Object.fromEntries(ALL.map((c) => [c.id, groupOf(c, 'me')]))).toEqual({
      offerer: 'needsAction',
      waiting: 'chats',
      asker: 'needsAction',
      dealer: 'activeDeals',
      confirmed: 'activeDeals',
      talker: 'chats',
    });
    expect(groupConversations(ALL, 'me').map((g) => g.group)).toEqual([
      'needsAction',
      'activeDeals',
      'chats',
    ]);
  });

  it('asks for a rating of a finished swap, after what is more urgent, for two weeks', () => {
    const finished = (id: string, waitsFor: string[], daysAgo = 1) =>
      conversation(
        id,
        offers(open(id, 'completed', waitsFor, { at: at(Date.now() - daysAgo * DAY) as never })),
      );
    const all = [
      finished('fresh', ['me', 'fresh']),
      finished('iRated', ['iRated']),
      finished('long-ago', ['me'], RATING_DAYS + 1),
      ...ALL,
    ];
    expect(waitingFor(all, 'me').map((c) => c.id)).toEqual(['offerer', 'asker', 'fresh']);
  });

  it('adds up my unread messages', () => {
    expect(totalUnread(ALL, 'me')).toBe(3);
  });
});

describe('InboxScreen', () => {
  const renderInbox = () =>
    render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <TabBarVisibilityProvider>
          <InboxScreen me="me" />
        </TabBarVisibilityProvider>
      </SafeAreaProvider>,
    );

  it('puts a dot on a swap until it is answered, where there is no number', async () => {
    await renderInbox();
    expect(screen.getByTestId('inbox-new-asker')).toBeTruthy();
    expect(screen.queryByTestId('inbox-new-offerer')).toBeNull();
    expect(screen.queryByTestId('inbox-new-dealer')).toBeNull();
  });

  it('shows the groups with names, games, what needs doing and unread counts', async () => {
    await renderInbox();
    expect(screen.getByText('Needs action')).toBeTruthy();
    expect(screen.getByText('Active deals')).toBeTruthy();
    expect(screen.getByText('user_offerer')).toBeTruthy();
    expect(screen.getByText('2 offers are waiting for you')).toBeTruthy();
    // Three covers, and how many more.
    expect(screen.getByText(/\+1/)).toBeTruthy();
    expect(screen.getByText('Did it happen? Confirm')).toBeTruthy();
    expect(screen.getByText(/Waiting for .*user_confirmed.* to confirm/)).toBeTruthy();
    expect(screen.getByText('See you at 6')).toBeTruthy();
    expect(screen.getByTestId('inbox-unread-offerer')).toBeTruthy();
    expect(screen.queryByTestId('inbox-unread-dealer')).toBeNull();
    await fireEvent.press(screen.getByTestId('inbox-row-dealer'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/conversations/[id]',
      params: { id: 'dealer' },
    });
  });

  it('shows the game they talked about when no offer is open', async () => {
    mockConversations = ALL.filter((c) => c.id === 'talker');
    await renderInbox();
    expect(screen.getByText(/Talked About/)).toBeTruthy();
  });

  it('invites to find games when there are no conversations', async () => {
    mockConversations = [];
    await renderInbox();
    await fireEvent.press(screen.getByText('Find games'));
    expect(mockPush).toHaveBeenCalledWith('/search');
  });
});

describe('perfect matches in the inbox', () => {
  const perfect = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      id: `t${i}`,
      igdbGameId: i + 1,
      gameTitle: `Theirs ${i}`,
      platform: 'ps5',
      ownerId: `p${i}`,
      mine: { id: `m${i}`, igdbGameId: 500 + i, gameTitle: `Mine ${i}`, platform: 'ps5' },
    }));
  const show = () =>
    render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <TabBarVisibilityProvider>
          <InboxScreen me="me" />
        </TabBarVisibilityProvider>
      </SafeAreaProvider>,
    );

  it('opens the ready offer of the only one', async () => {
    mockConversations = [];
    mockPerfect = perfect(1);
    await show();
    await fireEvent.press(screen.getByTestId('inbox-perfect'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/swap/[listingId]',
      params: { listingId: 't0', mine: 'm0' },
    });
  });

  it('keeps many in one row with their number, above the chats', async () => {
    mockConversations = ALL;
    mockPerfect = perfect(300);
    await show();
    expect(screen.getAllByTestId('inbox-perfect')).toHaveLength(1);
    expect(screen.getByText(/20\+/)).toBeTruthy();
    expect(screen.getByTestId('inbox-row-offerer')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('inbox-perfect'));
    expect(mockNavigate).toHaveBeenCalledWith('/matches');
  });
});
