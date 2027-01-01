import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { useAddDraft } from '@/features/listings/addDraft';
import { IdentifyScreen } from '@/features/listings/IdentifyScreen';
import { SuggestToList } from '@/features/listings/SuggestToList';

const mockPush = jest.fn();
const mockLookup = jest.fn();
const mockConfirm = jest.fn();
const mockRequestPermission = jest.fn();
let mockPermission: Record<string, unknown> | null = { granted: true, canAskAgain: true };
let mockScan: ((result: { data: string }) => void) | undefined;
let mockSelectGame: ((record: unknown) => void) | undefined;

jest.mock('@/features/wantlist/useCovers', () => ({ useCovers: () => ({}) }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useIsFocused: () => true,
  useFocusEffect: jest.fn(),
}));
jest.mock('expo-camera', () => ({
  useCameraPermissions: () => [mockPermission, mockRequestPermission],
  CameraView: ({ onBarcodeScanned }: { onBarcodeScanned: (r: { data: string }) => void }) => {
    mockScan = onBarcodeScanned;
    return null;
  },
}));
jest.mock('@/features/listings/barcodeApi', () => ({
  lookupBarcode: (...args: unknown[]) => mockLookup(...args),
  confirmBarcode: (...args: unknown[]) => mockConfirm(...args),
}));
jest.mock('@/features/search/algolia', () => ({
  isSearchConfigured: () => false,
  searchClient: () => null,
}));
// Game search has its own tests; here it just hands back a pick.
jest.mock('@/features/catalog/GameSearch', () => {
  const actual = jest.requireActual<typeof import('@/features/catalog/GameSearch')>(
    '@/features/catalog/GameSearch',
  );
  return {
    ...actual,
    GameSearch: ({ onSelect }: { onSelect: (record: unknown) => void }) => {
      mockSelectGame = onSelect;
      const { Text } = jest.requireActual('react-native') as typeof import('react-native');
      return <Text testID="game-search">search</Text>;
    },
  };
});

let mockLibrary: unknown[] = [];
let mockMine: unknown[] = [];
const mockOffer = jest.fn();
jest.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ status: 'signedIn', user: { uid: 'me' } }),
}));
jest.mock('@/features/library/libraryApi', () => ({
  useLibrary: () => ({ status: 'ready', games: mockLibrary }),
  useOfferOwned: () => mockOffer,
}));
jest.mock('@/features/listings/myListings', () => ({
  useMyListings: () => ({ status: 'ready', listings: mockMine }),
}));
let mockPopular: { title: string; count: number }[] = [];
jest.mock('@/features/search/usePopularGames', () => ({ usePopularGames: () => mockPopular }));

const EAN = '0711719541783';
const ELDEN_RING = {
  objectID: '119133',
  title: 'Elden Ring',
  slug: 'elden-ring',
  platforms: ['ps4', 'ps5'],
  coverImageId: 'co4jni',
  genres: [],
  altNames: [],
};
const ZELDA = {
  ...ELDEN_RING,
  objectID: '7346',
  title: 'Zelda',
  slug: 'zelda',
  platforms: ['switch'],
};

beforeEach(() => {
  jest.clearAllMocks();
  mockPermission = { granted: true, canAskAgain: true };
  mockScan = undefined;
  mockSelectGame = undefined;
  mockConfirm.mockResolvedValue(undefined);
  useAddDraft.getState().reset();
});

async function scan(data: string) {
  await act(async () => mockScan?.({ data }));
}

describe('SuggestToList', () => {
  const owned = (id: number, gameTitle: string) => ({
    id: `${id}_ps5`,
    igdbGameId: id,
    platform: 'ps5',
    gameTitle,
  });

  it('offers games from the library that aren’t listed yet, then popular ones', async () => {
    mockLibrary = [owned(1, 'Elden Ring'), owned(2, 'Halo')];
    mockMine = [{ igdbGameId: 2, platform: 'ps5', status: 'active' }];
    mockPopular = [{ title: 'FIFA 25', count: 4 }];
    const onSearch = jest.fn();
    await render(<SuggestToList onSearch={onSearch} />);
    expect(screen.queryByTestId('suggest-2_ps5')).toBeNull();
    // Game and console are known: straight to the form.
    await fireEvent.press(screen.getByTestId('suggest-1_ps5'));
    expect(mockOffer).toHaveBeenCalledWith(mockLibrary[0]);
    await fireEvent.press(screen.getByTestId('suggest-popular-FIFA 25'));
    expect(onSearch).toHaveBeenCalledWith('FIFA 25');
  });

  it('names well-known games when there is nothing to go by', async () => {
    mockLibrary = [];
    mockPopular = [];
    await render(<SuggestToList onSearch={jest.fn()} />);
    expect(screen.queryByTestId('suggest-library')).toBeNull();
    expect(screen.getByTestId('suggested-games')).toBeTruthy();
  });
});

describe('IdentifyScreen', () => {
  it('goes straight to search when scanning is off (the default)', async () => {
    await render(<IdentifyScreen />);
    expect(screen.getByTestId('game-search')).toBeTruthy();
    expect(screen.queryByTestId('mode-scan')).toBeNull();
    expect(mockScan).toBeUndefined();
  });

  it('matches a known barcode instantly and continues with its platform', async () => {
    mockLookup.mockResolvedValue({
      ean: EAN,
      match: { game: ELDEN_RING, platform: 'ps5', trusted: true },
      suggestions: [],
    });
    await render(<IdentifyScreen scanning />);
    await scan('711719541783'); // UPC-A, normalized to EAN-13
    expect(mockLookup).toHaveBeenCalledWith(EAN);
    expect(screen.getByText('Is this your game?')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('match-yes'));
    expect(screen.getByTestId('pick-platform-ps5').props.accessibilityState).toMatchObject({
      selected: true,
    });
    await fireEvent.press(screen.getByTestId('identify-continue'));
    expect(useAddDraft.getState()).toMatchObject({
      game: { igdbGameId: 119133, title: 'Elden Ring', platforms: ['ps4', 'ps5'] },
      platform: 'ps5',
      ean: EAN,
    });
    expect(mockConfirm).toHaveBeenCalledWith({ ean: EAN, igdbGameId: 119133, platform: 'ps5' });
    expect(mockPush).toHaveBeenCalledWith('/add/details');
  });

  it('ignores codes that are not valid barcodes', async () => {
    await render(<IdentifyScreen scanning />);
    await scan('hello');
    expect(mockLookup).not.toHaveBeenCalled();
  });

  it('offers suggestions for an unknown barcode, then saves the confirmed mapping', async () => {
    mockLookup.mockResolvedValue({ ean: EAN, suggestions: [ELDEN_RING] });
    await render(<IdentifyScreen scanning />);
    await scan(EAN);
    expect(screen.getByText('Which one is it?')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('game-119133'));
    // Two platforms: the user must pick one.
    expect(screen.getByTestId('identify-continue').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    await fireEvent.press(screen.getByTestId('pick-platform-ps4'));
    await fireEvent.press(screen.getByTestId('identify-continue'));
    expect(mockConfirm).toHaveBeenCalledWith({ ean: EAN, igdbGameId: 119133, platform: 'ps4' });
  });

  it('falls back to search for a barcode nobody knows, and remembers it', async () => {
    mockLookup.mockResolvedValue({ ean: EAN, suggestions: [] });
    await render(<IdentifyScreen scanning />);
    await scan(EAN);
    await fireEvent.press(screen.getByTestId('unknown-search'));
    expect(screen.getByTestId('barcode-unknown')).toBeTruthy();
    await act(async () => mockSelectGame?.(ZELDA));
    // One platform: chosen automatically.
    await fireEvent.press(screen.getByTestId('identify-continue'));
    expect(useAddDraft.getState()).toMatchObject({ platform: 'switch', ean: EAN });
    expect(mockConfirm).toHaveBeenCalledWith({ ean: EAN, igdbGameId: 7346, platform: 'switch' });
  });

  it('identifies by search alone, without touching the barcode table', async () => {
    await render(<IdentifyScreen scanning />);
    await fireEvent.press(screen.getByTestId('mode-search'));
    await act(async () => mockSelectGame?.(ZELDA));
    await fireEvent.press(screen.getByTestId('identify-continue'));
    expect(useAddDraft.getState()).toMatchObject({ platform: 'switch', ean: null });
    expect(mockConfirm).not.toHaveBeenCalled();
  });

  it('lets the user retry or search when the lookup fails', async () => {
    mockLookup.mockRejectedValueOnce(new Error('offline'));
    await render(<IdentifyScreen scanning />);
    await scan(EAN);
    expect(screen.getByTestId('barcode-failed')).toBeTruthy();
  });

  describe('camera permission', () => {
    it('asks for the camera, with search as an alternative', async () => {
      mockPermission = { granted: false, canAskAgain: true };
      await render(<IdentifyScreen scanning />);
      await fireEvent.press(screen.getByTestId('camera-permission-button'));
      expect(mockRequestPermission).toHaveBeenCalled();
      await fireEvent.press(screen.getByTestId('search-instead'));
      expect(screen.getByTestId('game-search')).toBeTruthy();
    });

    it('sends the user to settings when access was refused for good', async () => {
      mockPermission = { granted: false, canAskAgain: false };
      const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
      await render(<IdentifyScreen scanning />);
      expect(screen.getByText('Open settings')).toBeTruthy();
      await fireEvent.press(screen.getByTestId('camera-permission-button'));
      expect(openSettings).toHaveBeenCalled();
    });
  });
});
