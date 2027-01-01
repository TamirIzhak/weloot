import { fireEvent, render, screen } from '@testing-library/react-native';

import { useAddDraft } from '@/features/listings/addDraft';
import { ListingForm } from '@/features/listings/ListingForm';
import type { Listing } from '@/features/listings/useListing';

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockPublish = jest.fn();
let mockSaved: Record<string, unknown> = { status: 'ready', items: [] };

jest.mock('@/features/wantlist/useCovers', () => ({ useCovers: () => ({}) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
const mockEdit = jest.fn();
const mockToast = jest.fn();
jest.mock('@/components', () => ({
  ...jest.requireActual<object>('@/components'),
  useToast: () => ({ show: mockToast }),
}));
const mockBack = jest.fn();
const mockDismiss = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush, dismiss: mockDismiss, back: mockBack }),
}));
jest.mock('@/features/listings/listingsApi', () => ({
  newListingId: () => 'req0000000000000001',
  publishListing: (...args: unknown[]) => mockPublish(...args),
  editListing: (...args: unknown[]) => mockEdit(...args),
  publishErrorReason: (e: { details?: { reason?: string } }) => e.details?.reason,
}));
const mockStashWishes = jest.fn();
jest.mock('@/features/listings/stashWishes', () => ({
  stashWishes: (...args: unknown[]) => mockStashWishes(...args),
}));
let mockStash: unknown[] = [];
jest.mock('@/features/wantlist/wantlistApi', () => ({
  useWantlist: () => ({ status: 'ready', items: mockStash }),
}));
jest.mock('@/features/catalog/GameSearch', () => {
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    GameSearch: ({ onSelect }: { onSelect: (game: object) => void }) => (
      <Pressable
        testID="found-returnal"
        onPress={() => onSelect({ objectID: '77', title: 'Returnal', platforms: ['ps5'] })}
      />
    ),
  };
});
jest.mock('@/features/location/savedLocations', () => ({ useSavedLocations: () => mockSaved }));

const HOME = {
  id: 'home',
  label: 'Home',
  address: 'Dizengoff 50, Tel Aviv',
  lat: 32.0754,
  lng: 34.7752,
  cityId: '5000',
  areaName: 'Tel Aviv - Yafo',
};
const WORK = { ...HOME, id: 'work', label: 'Work' };

const publishButton = () => screen.getByTestId('publish');
const disabled = () => publishButton().props.accessibilityState?.disabled === true;

beforeEach(() => {
  jest.clearAllMocks();
  mockSaved = { status: 'ready', items: [HOME, WORK] };
  mockPublish.mockResolvedValue('req0000000000000001');
  useAddDraft.getState().setIdentified(
    {
      igdbGameId: 119133,
      title: 'Elden Ring',
      coverImageId: 'co4jni',
      platforms: ['ps4', 'ps5'],
    },
    'ps5',
    null,
  );
});

describe('ListingForm', () => {
  it('pre-selects the first saved address and needs a condition', async () => {
    await render(<ListingForm uid="u1" />);
    expect(screen.getByText('Elden Ring')).toBeTruthy();
    expect(screen.getByTestId('saved-location-home').props.accessibilityState).toMatchObject({
      checked: true,
    });
    expect(disabled()).toBe(true);
    await fireEvent.press(screen.getByTestId('condition-like_new'));
    expect(disabled()).toBe(false);
  });

  it('publishes a trade listing from the chosen address and goes to the success screen', async () => {
    await render(<ListingForm uid="u1" />);
    await fireEvent.press(screen.getByTestId('saved-location-work'));
    await fireEvent.press(screen.getByTestId('condition-good'));
    await fireEvent(screen.getByTestId('has-case'), 'valueChange', false);
    await fireEvent.changeText(screen.getByTestId('notes-input'), '  light scratches  ');
    await fireEvent.press(publishButton());
    expect(mockPublish).toHaveBeenCalledWith({
      requestId: 'req0000000000000001',
      locationId: 'work',
      listing: {
        igdbGameId: 119133,
        platform: 'ps5',
        condition: 'good',
        hasCase: false,
        notes: 'light scratches',
        isForTrade: true,
        isForSale: false,
      },
    });
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/add/done',
      params: { listingId: 'req0000000000000001' },
    });
    // Kept until the success screen shows: clearing it here would redirect the form to +.
    expect(useAddDraft.getState().game).not.toBeNull();
  });

  it('asks for games from the stash and by search, and takes other offers too or not', async () => {
    mockStash = [
      { id: '5_any', igdbGameId: 5, gameTitle: 'Hades' },
      { id: '119133_any', igdbGameId: 119133, gameTitle: 'Elden Ring' },
    ];
    await render(<ListingForm uid="u1" />);
    await fireEvent.press(screen.getByTestId('condition-good'));
    expect(screen.getByTestId('swap-for-none')).toBeTruthy();
    expect(screen.queryByTestId('swap-for-119133_any')).toBeNull();
    await fireEvent.press(screen.getByTestId('swap-for-5_any'));
    await fireEvent.press(screen.getByTestId('swap-for-search'));
    await fireEvent.press(screen.getByTestId('found-returnal'));
    expect(screen.getByLabelText('Returnal, PS5').props.accessibilityState).toMatchObject({
      checked: true,
    });
    await fireEvent(screen.getByTestId('open-to-offers'), 'valueChange', false);
    await fireEvent.press(publishButton());
    expect(mockPublish).toHaveBeenCalledWith(
      expect.objectContaining({
        listing: expect.objectContaining({
          swapFor: [{ igdbGameId: 5 }, { igdbGameId: 77, platform: 'ps5' }],
          openToOffers: false,
        }),
      }),
    );
    expect(mockStashWishes).toHaveBeenCalledWith('u1', [
      { igdbGameId: 5, gameTitle: 'Hades' },
      { igdbGameId: 77, gameTitle: 'Returnal', platform: 'ps5' },
    ]);
    mockStash = [];
  });

  it('does not ask what to get in return when the game is only for sale', async () => {
    await render(<ListingForm uid="u1" />);
    await fireEvent.press(screen.getByTestId('for-sale'));
    expect(screen.getByTestId('swap-for')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('for-trade'));
    expect(screen.queryByTestId('swap-for')).toBeNull();
  });

  it('says what is still missing', async () => {
    await render(<ListingForm uid="u1" />);
    expect(screen.getByText('Still missing: condition')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('condition-good'));
    expect(screen.queryByTestId('publish-missing')).toBeNull();
  });

  it('in Quick Add, returns the new listing to the offer composer instead of the success screen', async () => {
    useAddDraft.setState({ quick: true });
    await render(<ListingForm uid="u1" />);
    await fireEvent.press(screen.getByTestId('condition-good'));
    await fireEvent.press(publishButton());
    expect(mockDismiss).toHaveBeenCalledWith(2);
    expect(mockReplace).not.toHaveBeenCalled();
    expect(useAddDraft.getState()).toMatchObject({
      quick: false,
      quickResult: 'req0000000000000001',
    });
    expect(useAddDraft.getState().takeQuickResult()).toBe('req0000000000000001');
    expect(useAddDraft.getState().quickResult).toBeNull();
  });

  it('needs a whole-shekel price between ₪10 and ₪1,000 for sale, sent in agorot', async () => {
    await render(<ListingForm uid="u1" />);
    await fireEvent.press(screen.getByTestId('condition-like_new'));
    await fireEvent.press(screen.getByTestId('for-sale'));
    expect(disabled()).toBe(true);
    await fireEvent.changeText(screen.getByTestId('price-input'), '5');
    expect(screen.getByText('Enter a price between ₪10 and ₪1,000.')).toBeTruthy();
    expect(disabled()).toBe(true);
    await fireEvent.changeText(screen.getByTestId('price-input'), '1₪50');
    expect(screen.getByTestId('price-input').props.value).toBe('150');
    expect(disabled()).toBe(false);
    await fireEvent.press(publishButton());
    expect(mockPublish).toHaveBeenCalledWith(
      expect.objectContaining({
        listing: expect.objectContaining({
          isForSale: true,
          isForTrade: true,
          askingPriceAgorot: 15000,
        }),
      }),
    );
  });

  it('needs trade, sale or both', async () => {
    await render(<ListingForm uid="u1" />);
    await fireEvent.press(screen.getByTestId('condition-like_new'));
    await fireEvent.press(screen.getByTestId('for-trade'));
    expect(disabled()).toBe(true);
  });

  it('needs an address: without one it offers to add it', async () => {
    mockSaved = { status: 'ready', items: [] };
    await render(<ListingForm uid="u1" />);
    await fireEvent.press(screen.getByTestId('condition-like_new'));
    expect(disabled()).toBe(true);
    await fireEvent.press(screen.getByTestId('add-address'));
    expect(mockPush).toHaveBeenCalledWith('/addresses/new');
  });

  it('explains a failed publish, keeps the form, and allows another try', async () => {
    mockPublish.mockRejectedValueOnce(
      Object.assign(new Error('x'), { details: { reason: 'unknownLocation' } }),
    );
    await render(<ListingForm uid="u1" />);
    await fireEvent.press(screen.getByTestId('condition-like_new'));
    await fireEvent.press(publishButton());
    expect(screen.getByTestId('publish-error').props.children).toBe(
      'That address is gone. Choose another one.',
    );
    expect(disabled()).toBe(false);
    expect(useAddDraft.getState().game).not.toBeNull();
  });
});

describe('correcting a published listing', () => {
  const listing = {
    id: 'l1',
    userId: 'u1',
    igdbGameId: 119133,
    platform: 'ps5',
    gameTitle: 'Elden Ring',
    condition: 'good',
    hasCase: true,
    notes: 'Works',
    isForTrade: false,
    isForSale: true,
    askingPriceAgorot: 15000,
    swapFor: [],
    openToOffers: true,
  } as unknown as Listing;

  it('starts from what it says, saves the change, and can take it back', async () => {
    mockEdit.mockResolvedValue(undefined);
    await render(<ListingForm uid="u1" editing={listing} />);
    // The address isn't asked again.
    expect(screen.queryByTestId('saved-location-home')).toBeNull();
    expect(screen.getByTestId('price-input').props.value).toBe('150');
    await fireEvent.changeText(screen.getByTestId('price-input'), '120');
    await fireEvent.press(publishButton());
    const terms = {
      condition: 'good',
      hasCase: true,
      notes: 'Works',
      isForTrade: false,
      isForSale: true,
      askingPriceAgorot: 12000,
    };
    expect(mockEdit).toHaveBeenCalledWith({ listingId: 'l1', changes: terms });
    expect(mockPublish).not.toHaveBeenCalled();
    expect(mockBack).toHaveBeenCalled();
    const { undo } = mockToast.mock.calls[0][2] as { undo: () => void };
    undo();
    expect(mockEdit).toHaveBeenLastCalledWith({
      listingId: 'l1',
      changes: { ...terms, askingPriceAgorot: 15000, swapFor: [], openToOffers: true },
    });
  });

  it('stays on the page when saving fails', async () => {
    mockEdit.mockRejectedValue(new Error('offline'));
    await render(<ListingForm uid="u1" editing={listing} />);
    await fireEvent.press(publishButton());
    expect(await screen.findByTestId('publish-error')).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();
  });
});
