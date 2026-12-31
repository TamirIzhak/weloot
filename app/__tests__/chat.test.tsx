import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { Linking, Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider, useKeyboardSpace } from '@/components';
import { useNews } from '@/features/news/news';
import { ConversationScreen } from '@/features/chat/ConversationScreen';

const mockPush = jest.fn();
const mockSendMessage = jest.fn();
const mockMarkRead = jest.fn();
const mockRespond = jest.fn();
const mockDealAction = jest.fn();
const mockRate = jest.fn();
let mockRated: boolean | 'loading' = false;
let mockConversation: unknown = 'loading';
let mockMessages: unknown[] | null = [];
let mockOffers = new Map<string, unknown>();

const mockFeel = jest.fn();
jest.mock('@/features/feel/feel', () => ({ feel: (feeling: string) => mockFeel(feeling) }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
// The header's title and menu are given to the navigator; show the menu as it would.
jest.mock('expo-router/stack', () => ({
  Stack: {
    Screen: ({ options }: { options: { headerRight?: () => ReactElement } }) =>
      options.headerRight?.() ?? null,
  },
}));
let mockListingStatus = 'active';
jest.mock('@/features/listings/useListing', () => ({
  useListing: () => ({
    status: 'ready',
    listing: { platform: 'ps5', status: mockListingStatus },
  }),
}));
const mockSetBlocked = jest.fn();
let mockBlocked: string[] = [];
jest.mock('@/features/safety/blockApi', () => ({
  setBlocked: (...args: unknown[]) => mockSetBlocked(...args),
}));
jest.mock('@/features/profile/settingsApi', () => ({
  useUserSettings: () => ({ status: 'ready', settings: { blockedUserIds: mockBlocked } }),
}));
jest.mock('@/features/profile/usePublicProfile', () => ({
  usePublicProfile: () => ({ status: 'ready', profile: { username: 'dana_games' } }),
}));
const mockPickPhotos = jest.fn();
jest.mock('@/features/listings/pickPhotos', () => ({
  pickPhotos: (...args: unknown[]) => mockPickPhotos(...args),
}));
jest.mock('@/features/listings/photos', () => ({
  preparePhoto: async (uri: string) => `${uri}-small`,
  photoUrl: async (path: string) => {
    if (path.includes('gone')) throw new Error('not found');
    return `https://photos.test/${path}`;
  },
}));
const mockPickFile = jest.fn();
const mockUploadFile = jest.fn();
jest.mock('@/features/chat/pickChatFile', () => ({
  pickFile: () => mockPickFile(),
  uploadChatFile: (...args: unknown[]) => mockUploadFile(...args),
}));
const mockUpload = jest.fn();
jest.mock('@/features/chat/uploadChatPhotos', () => ({
  uploadChatPhotos: (...args: unknown[]) => mockUpload(...args),
}));
jest.mock('@/features/chat/chatApi', () => ({
  useMessages: () => mockMessages,
  useOffers: () => mockOffers,
}));
jest.mock('@/features/offers/offersApi', () => {
  class OfferError extends Error {
    reason: string;
    constructor(reason: string) {
      super(reason);
      this.reason = reason;
    }
  }
  return {
    OfferError,
    useConversation: () => mockConversation,
    sendMessage: (...args: unknown[]) => mockSendMessage(...args),
    markConversationRead: (...args: unknown[]) => mockMarkRead(...args),
    respondToOffer: (...args: unknown[]) => mockRespond(...args),
    dealAction: (...args: unknown[]) => mockDealAction(...args),
    rateUser: (...args: unknown[]) => mockRate(...args),
    useMyRating: () => mockRated,
  };
});

const at = (ms: number) => ({ toMillis: () => ms });
const CONVERSATION = {
  id: 'l1_me',
  listingId: 'l1',
  ownerId: 'dana',
  otherId: 'me',
  participants: ['dana', 'me'],
  openedWith: 'offer',
  unread: { me: 2, dana: 0 },
  currentOfferId: 'o2',
  createdAt: at(1),
  updatedAt: at(1),
};
const item = (title: string, ownerId: string) => ({
  ownerId,
  igdbGameId: 1,
  gameTitle: title,
  platform: 'ps5',
});
const offer = (id: string, fromUid: string, overrides: Record<string, unknown> = {}) => ({
  id,
  fromUid,
  toUid: fromUid === 'me' ? 'dana' : 'me',
  itemsFrom: fromUid === 'me' ? ['mine'] : ['l1'],
  itemsTo: fromUid === 'me' ? ['l1'] : ['mine'],
  listingIds: ['mine', 'l1'],
  items: { mine: item('My Game', 'me'), l1: item('Elden Ring', 'dana') },
  cashAgorot: 5000,
  cashPayerId: 'me',
  status: 'pending',
  expiresAt: at(9e12),
  createdAt: at(1),
  updatedAt: at(1),
  ...overrides,
});
// Newest first, as the inverted list wants them.
const MESSAGES = [
  { id: 'm4', senderId: 'dana', type: 'offer', offerId: 'o2', createdAt: at(4) },
  { id: 'm3', senderId: 'system', type: 'system', event: 'offer_declined', createdAt: at(3) },
  { id: 'm2', senderId: 'me', type: 'offer', offerId: 'o1', createdAt: at(2) },
  { id: 'm1', senderId: 'dana', type: 'text', text: 'Hi! Still interested?', createdAt: at(1) },
];

const SAFE_AREA = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
const renderChat = (ui: ReactElement = <ConversationScreen conversationId="l1_me" me="me" />) =>
  render(
    <SafeAreaProvider initialMetrics={SAFE_AREA}>
      <ToastProvider>{ui}</ToastProvider>
    </SafeAreaProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockBlocked = [];
  mockSetBlocked.mockResolvedValue(undefined);
  mockConversation = CONVERSATION;
  mockMessages = MESSAGES;
  mockOffers = new Map<string, unknown>([
    ['o1', offer('o1', 'me', { status: 'declined' })],
    ['o2', offer('o2', 'dana', { cashAgorot: 0, cashPayerId: undefined })],
  ]);
  mockSendMessage.mockResolvedValue({ ok: true });
  mockMarkRead.mockResolvedValue({ ok: true });
  mockRespond.mockResolvedValue({ status: 'accepted' });
});

describe('photos in a chat (#167)', () => {
  async function pick(...uris: string[]) {
    mockPickPhotos.mockResolvedValue(uris.map((uri) => ({ uri, width: 10, height: 10 })));
    await fireEvent.press(screen.getByTestId('chat-attach'));
    await fireEvent.press(screen.getByTestId('chat-photos-library'));
    await act(async () => undefined);
  }

  it('sends the chosen photos, without the ones taken out', async () => {
    mockUpload.mockResolvedValue(['id1']);
    await renderChat();
    await pick('a', 'b');
    expect(mockPickPhotos).toHaveBeenCalledWith('library', 5);
    await fireEvent.press(screen.getAllByTestId('chat-photo-remove')[0]!);
    await fireEvent.press(screen.getByTestId('chat-send'));
    await act(async () => undefined);
    expect(mockUpload).toHaveBeenCalledWith('l1_me', 'me', ['b-small']);
    expect(mockSendMessage).toHaveBeenCalledWith({ conversationId: 'l1_me', photoIds: ['id1'] });
    expect(screen.queryByTestId('chat-photos-to-send')).toBeNull();
  });

  it('keeps the photos and the text when sending fails', async () => {
    mockUpload.mockRejectedValue(new Error('offline'));
    await renderChat();
    await pick('a');
    await fireEvent.changeText(screen.getByTestId('chat-input'), 'The receipt');
    await fireEvent.press(screen.getByTestId('chat-send'));
    await act(async () => undefined);
    expect(mockSendMessage).not.toHaveBeenCalled();
    expect(screen.getByTestId('chat-photos-to-send')).toBeTruthy();
    expect(screen.getByDisplayValue('The receipt')).toBeTruthy();
  });

  it('shows received photos, opens one large, and says when one is gone', async () => {
    mockMessages = [
      {
        id: 'p1',
        senderId: 'dana',
        type: 'text',
        photoPaths: ['x.jpg', 'gone.jpg'],
        createdAt: at(1),
      },
    ];
    await renderChat();
    await act(async () => undefined);
    expect(screen.getByLabelText('This photo is no longer available')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Open the photo'));
    expect(screen.getByTestId('photo-viewer')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('photo-close'));
    expect(screen.queryByTestId('photo-viewer')).toBeNull();
  });
});

describe('files in a chat (#167)', () => {
  const PDF = { uri: 'content://r', name: 'receipt.pdf', size: 300_000, type: 'application/pdf' };
  async function pickFile(file: object | null) {
    mockPickFile.mockResolvedValue(file);
    await fireEvent.press(screen.getByTestId('chat-attach'));
    await fireEvent.press(screen.getByTestId('chat-attach-file'));
    await act(async () => undefined);
  }

  it('sends any file', async () => {
    mockUploadFile.mockResolvedValue('file1');
    await renderChat();
    await pickFile(PDF);
    expect(screen.getByText('293 KB')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('chat-send'));
    await act(async () => undefined);
    expect(mockUploadFile).toHaveBeenCalledWith('l1_me', 'me', PDF);
    expect(mockSendMessage).toHaveBeenCalledWith({
      conversationId: 'l1_me',
      file: { id: 'file1', name: 'receipt.pdf' },
    });
    expect(screen.queryByTestId('chat-file-to-send')).toBeNull();
  });

  it('refuses a file over 10 MB, and does nothing when canceled', async () => {
    await renderChat();
    await pickFile(null);
    expect(screen.queryByTestId('chat-file-to-send')).toBeNull();
    await pickFile({ ...PDF, size: 10 * 1024 * 1024 + 1 });
    expect(screen.getByText('The file is too big. The limit is 10 MB.')).toBeTruthy();
    expect(screen.queryByTestId('chat-file-to-send')).toBeNull();
  });

  it('refuses a file that installs an app', async () => {
    await renderChat();
    await pickFile({ ...PDF, name: 'game.apk' });
    expect(screen.getByText('Files that install apps can’t be sent here.')).toBeTruthy();
    expect(screen.queryByTestId('chat-file-to-send')).toBeNull();
  });

  it('downloads a received file', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    mockMessages = [
      {
        id: 'f1',
        senderId: 'dana',
        type: 'text',
        file: { path: 'conversations/l1_me/dana/f1', name: 'receipt.pdf', size: 3_000_000 },
        createdAt: at(1),
      },
    ];
    await renderChat();
    expect(screen.getByText('3 MB')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('chat-file'));
    await act(async () => undefined);
    expect(open).toHaveBeenCalledWith('https://photos.test/conversations/l1_me/dana/f1');
  });
});

describe('ConversationScreen', () => {
  it('shows texts, offer cards and system messages in the reader’s language, and clears unread', async () => {
    await renderChat();
    expect(screen.getByText('Hi! Still interested?')).toBeTruthy();
    expect(screen.getByText('Your offer')).toBeTruthy();
    expect(screen.getByText('Offer from dana_games')).toBeTruthy();
    expect(screen.getByText('The offer was declined.')).toBeTruthy();
    expect(screen.getByText(/paid by you/)).toBeTruthy();
    expect(mockMarkRead).toHaveBeenCalledWith({ conversationId: 'l1_me' });
  });

  it('lets the recipient of the latest pending offer accept, counter or decline it', async () => {
    await renderChat();
    // My old, declined offer has no actions; their pending one does.
    expect(screen.queryByTestId('offer-withdraw-o1')).toBeNull();
    await fireEvent.press(screen.getByTestId('offer-accept-o2'));
    expect(mockRespond).toHaveBeenCalledWith({
      conversationId: 'l1_me',
      offerId: 'o2',
      action: 'accept',
    });
    expect(mockFeel.mock.calls).toEqual([['success']]);
    await fireEvent.press(screen.getByTestId('offer-counter-o2'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/offer/[listingId]',
      params: { listingId: 'l1', conversationId: 'l1_me', counter: 'o2' },
    });
    await fireEvent.press(screen.getByTestId('offer-decline-o2'));
    expect(mockRespond).toHaveBeenLastCalledWith({
      conversationId: 'l1_me',
      offerId: 'o2',
      action: 'decline',
    });
  });

  it('lets the sender withdraw their pending offer', async () => {
    mockConversation = { ...CONVERSATION, currentOfferId: 'o1' };
    mockOffers.set('o1', offer('o1', 'me'));
    await renderChat();
    expect(screen.queryByTestId('offer-accept-o1')).toBeNull();
    await fireEvent.press(screen.getByTestId('offer-withdraw-o1'));
    expect(mockRespond).toHaveBeenCalledWith({
      conversationId: 'l1_me',
      offerId: 'o1',
      action: 'withdraw',
    });
  });

  it('explains why an answer failed', async () => {
    const { OfferError } = jest.requireMock('@/features/offers/offersApi') as {
      OfferError: new (reason: string) => Error;
    };
    mockRespond.mockRejectedValue(new OfferError('offerExpired'));
    await renderChat();
    await fireEvent.press(screen.getByTestId('offer-accept-o2'));
    expect(screen.getByText('This offer expired. Send a new one instead.')).toBeTruthy();
  });

  it('sends a message and opens the offer composer', async () => {
    await renderChat();
    expect(screen.getByTestId('chat-send').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    await fireEvent.changeText(screen.getByTestId('chat-input'), '  See you at 6  ');
    await fireEvent.press(screen.getByTestId('chat-send'));
    expect(mockSendMessage).toHaveBeenCalledWith({ conversationId: 'l1_me', text: 'See you at 6' });
    expect(screen.getByTestId('chat-input').props.value).toBe('');
    await fireEvent.press(screen.getByTestId('chat-offer'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/offer/[listingId]',
      params: { listingId: 'l1', conversationId: 'l1_me' },
    });
  });

  it('takes no offers for a game that is gone', async () => {
    mockListingStatus = 'closed';
    await renderChat();
    expect(screen.queryByTestId('chat-offer')).toBeNull();
    mockListingStatus = 'active';
  });

  it('shows the deal header and the safety tips once a deal is agreed, and no new offers', async () => {
    mockConversation = {
      ...CONVERSATION,
      unread: { me: 0 },
      deal: {
        status: 'agreed',
        offerId: 'o2',
        itemsOwner: ['l1'],
        itemsOther: ['mine'],
        cashAgorot: 0,
        confirmedBy: [],
        fulfillmentMethod: 'in_person',
        agreedAt: at(5),
      },
    };
    mockOffers.set(
      'o2',
      offer('o2', 'dana', { status: 'accepted', cashAgorot: 0, cashPayerId: undefined }),
    );
    mockMessages = [
      { id: 'm6', senderId: 'system', type: 'safety_tips', createdAt: at(6) },
      ...MESSAGES,
    ];
    await renderChat();
    expect(screen.getByText('Deal agreed: meet and swap')).toBeTruthy();
    expect(screen.getByText('You give: My Game · You get: Elden Ring')).toBeTruthy();
    expect(screen.getByTestId('safety-tips')).toBeTruthy();
    expect(screen.queryByTestId('chat-offer')).toBeNull();
    expect(screen.queryByTestId('offer-accept-o2')).toBeNull();
    expect(mockMarkRead).not.toHaveBeenCalled();
  });

  describe('deal actions (#47)', () => {
    const withDeal = (deal: Record<string, unknown>) => {
      mockConversation = {
        ...CONVERSATION,
        unread: { me: 0 },
        deal: {
          status: 'agreed',
          offerId: 'o2',
          itemsOwner: ['l1'],
          itemsOther: ['mine'],
          cashAgorot: 0,
          confirmedBy: [],
          fulfillmentMethod: 'in_person',
          agreedAt: at(5),
          ...deal,
        },
      };
      mockOffers.set(
        'o2',
        offer('o2', 'dana', { status: 'accepted', cashAgorot: 0, cashPayerId: undefined }),
      );
    };
    beforeEach(() => mockDealAction.mockResolvedValue({ status: 'awaiting_confirmation' }));

    it('agreed: Swapped confirms; Cancel asks for a reason first', async () => {
      withDeal({});
      await renderChat();
      await fireEvent.press(screen.getByTestId('deal-swapped'));
      expect(mockDealAction).toHaveBeenCalledWith({ conversationId: 'l1_me', action: 'confirm' });
      await fireEvent.press(screen.getByTestId('deal-cancel'));
      expect(screen.getByTestId('deal-cancel-confirm').props.accessibilityState).toMatchObject({
        disabled: true,
      });
      await fireEvent.changeText(screen.getByTestId('deal-cancel-reason'), ' Found another copy ');
      await fireEvent.press(screen.getByTestId('deal-cancel-confirm'));
      expect(mockDealAction).toHaveBeenLastCalledWith({
        conversationId: 'l1_me',
        action: 'cancel',
        reason: 'Found another copy',
      });
    });

    it('is felt when my confirmation completes the swap, not before', async () => {
      withDeal({ status: 'awaiting_confirmation', confirmedBy: ['dana'] });
      await renderChat();
      await fireEvent.press(screen.getByTestId('deal-no'));
      expect(mockFeel).not.toHaveBeenCalled();
      mockDealAction.mockResolvedValue({ status: 'completed' });
      await fireEvent.press(screen.getByTestId('deal-yes'));
      expect(mockFeel.mock.calls).toEqual([['success']]);
    });

    it('awaiting my confirmation: "Did you swap…?" Yes / No', async () => {
      useNews.setState({ ready: true, noticed: {} });
      withDeal({ status: 'awaiting_confirmation', confirmedBy: ['dana'] });
      await renderChat();
      expect(useNews.getState().noticed.me?.waiting).toHaveLength(1);
      expect(screen.getByText('Did you swap My Game, Elden Ring with dana_games?')).toBeTruthy();
      expect(screen.queryByTestId('deal-swapped')).toBeNull();
      await fireEvent.press(screen.getByTestId('deal-no'));
      expect(mockDealAction).toHaveBeenCalledWith({ conversationId: 'l1_me', action: 'dispute' });
      await fireEvent.press(screen.getByTestId('deal-yes'));
      expect(mockDealAction).toHaveBeenLastCalledWith({
        conversationId: 'l1_me',
        action: 'confirm',
      });
    });

    it('completed: asks to rate the other trader once (#36)', async () => {
      mockRated = false;
      mockRate.mockResolvedValue({ ratingId: 'l1_me_me' });
      withDeal({ status: 'completed', confirmedBy: ['dana', 'me'] });
      await renderChat();
      expect(screen.getByText('How was the swap with dana_games?')).toBeTruthy();
      expect(screen.getByTestId('rate-send').props.accessibilityState).toMatchObject({
        disabled: true,
      });
      await fireEvent.press(screen.getByTestId('rate-star-4'));
      await fireEvent.changeText(screen.getByTestId('rate-comment'), ' On time ');
      await fireEvent.press(screen.getByTestId('rate-send'));
      expect(mockRate).toHaveBeenCalledWith({
        conversationId: 'l1_me',
        stars: 4,
        comment: 'On time',
      });
      // At once: the listener that said "not rated" has ended.
      expect(screen.queryByTestId('rate-card')).toBeNull();
      expect(screen.getByTestId('rate-done')).toBeTruthy();

      mockRated = true;
      await renderChat();
      expect(screen.queryByTestId('rate-card')).toBeNull();
      expect(screen.getByTestId('rate-done')).toBeTruthy();
    });

    it('completed: says what entered my library, and leads there', async () => {
      withDeal({ status: 'completed', confirmedBy: ['dana', 'me'], inLibrary: true });
      await renderChat();
      expect(screen.getByText(/Now in your library: .*Elden Ring/)).toBeTruthy();
      await fireEvent.press(screen.getByTestId('deal-to-library'));
      expect(mockPush).toHaveBeenCalledWith({
        pathname: '/me/[section]',
        params: { section: 'library' },
      });
    });

    it('says nothing about the library for a deal from before', async () => {
      withDeal({ status: 'completed', confirmedBy: ['dana', 'me'] });
      await renderChat();
      expect(screen.queryByTestId('deal-in-library')).toBeNull();
    });

    it('after my confirmation: waits for the other side, no buttons', async () => {
      withDeal({ status: 'awaiting_confirmation', confirmedBy: ['me'] });
      await renderChat();
      expect(screen.getByTestId('deal-waiting')).toBeTruthy();
      expect(screen.queryByTestId('deal-yes')).toBeNull();
    });
  });

  describe('the message box', () => {
    it('stays above the keyboard and clear of the phone’s navigation bar', async () => {
      const { Keyboard } = jest.requireActual('react-native') as typeof import('react-native');
      const listeners: Record<string, (event: unknown) => void> = {};
      const spy = jest.spyOn(Keyboard, 'addListener').mockImplementation(((
        name: string,
        run: (event: unknown) => void,
      ) => {
        listeners[name.replace(/^keyboard(Did|Will)/, '')] = run;
        return { remove: () => undefined };
      }) as never);
      const { result } = await renderHook(() => useKeyboardSpace(), {
        wrapper: ({ children }: { children: ReactNode }) => (
          <SafeAreaProvider
            initialMetrics={{ ...SAFE_AREA, insets: { ...SAFE_AREA.insets, bottom: 24 } }}
          >
            {children}
          </SafeAreaProvider>
        ),
      });
      expect(result.current).toBe(0);
      await act(async () => listeners.Show?.({ endCoordinates: { height: 300 } }));
      expect(result.current).toBe(Platform.OS === 'android' ? 324 : 300);
      await act(async () => listeners.Hide?.({}));
      expect(result.current).toBe(0);
      spy.mockRestore();
    });

    it('offers first questions, which fill the box and leave once I wrote', async () => {
      mockMessages = [];
      await renderChat();
      await fireEvent.press(screen.getByTestId('chat-question-where'));
      expect(screen.getByTestId('chat-input').props.value).toBe('Where can we meet?');
      expect(mockSendMessage).not.toHaveBeenCalled();
      expect(screen.queryByTestId('chat-questions')).toBeNull();
    });

    it('shows the game, which opens its page', async () => {
      await renderChat();
      await fireEvent.press(screen.getByTestId('chat-game'));
      expect(mockPush).toHaveBeenCalledWith({ pathname: '/listings/[id]', params: { id: 'l1' } });
    });
  });

  describe('report and block (#37)', () => {
    it('reports or blocks the other person from the chat menu (block asks first)', async () => {
      await renderChat();
      await fireEvent.press(screen.getByTestId('chat-menu'));
      await fireEvent.press(screen.getByTestId('chat-report'));
      expect(mockPush).toHaveBeenCalledWith({
        pathname: '/report',
        params: { targetType: 'user', targetId: 'dana', name: 'dana_games' },
      });
      expect(screen.queryByTestId('sheet')).toBeNull();
      await fireEvent.press(screen.getByTestId('chat-menu'));
      await fireEvent.press(screen.getByTestId('chat-block'));
      expect(mockSetBlocked).not.toHaveBeenCalled();
      expect(screen.getByText('Block dana_games?')).toBeTruthy();
      await fireEvent.press(screen.getByTestId('chat-block-confirm'));
      expect(mockSetBlocked).toHaveBeenCalledWith('dana', true);
    });

    it('reports someone else’s message with a long press, and says which', async () => {
      await renderChat();
      await fireEvent(screen.getByTestId('message-m1'), 'longPress');
      await fireEvent.press(screen.getByTestId('chat-report-message'));
      expect(mockPush).toHaveBeenCalledWith({
        pathname: '/report',
        params: {
          targetType: 'message',
          targetId: 'l1_me~m1',
          name: 'dana_games',
          quote: 'Hi! Still interested?',
        },
      });
    });

    it('after blocking: no message bar, and Unblock', async () => {
      mockBlocked = ['dana'];
      await renderChat();
      expect(screen.queryByTestId('chat-input')).toBeNull();
      expect(screen.getByTestId('chat-blocked')).toBeTruthy();
      await fireEvent.press(screen.getByTestId('chat-unblock'));
      expect(mockSetBlocked).toHaveBeenCalledWith('dana', false);
    });
  });

  it('says to slow down when messages hit the rate limit (#38)', async () => {
    const { OfferError } = jest.requireMock('@/features/offers/offersApi') as {
      OfferError: new (reason: string) => Error;
    };
    mockSendMessage.mockRejectedValue(new OfferError('rateLimited'));
    await renderChat();
    await fireEvent.changeText(screen.getByTestId('chat-input'), 'hi');
    await fireEvent.press(screen.getByTestId('chat-send'));
    expect(screen.getByText(/Take a short break/)).toBeTruthy();
  });

  it('says when a chat isn’t available', async () => {
    mockConversation = null;
    await renderChat();
    expect(screen.getByTestId('chat-not-found')).toBeTruthy();
  });
});
