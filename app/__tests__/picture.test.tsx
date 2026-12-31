import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { avatarFor, type UserProfile } from '@weloot/shared';

import { ToastProvider } from '@/components';
import { PictureScreen } from '@/features/profile/PictureScreen';

const mockUpdateDoc = jest.fn();
const mockPutFile = jest.fn();
const mockDeleteObject = jest.fn();
const mockLibrary = jest.fn();
const mockCamera = jest.fn();
let mockGranted = true;

jest.mock('@react-native-firebase/firestore', () => ({
  getFirestore: () => ({}),
  doc: (_db: unknown, ...segments: string[]) => segments.join('/'),
  deleteField: () => 'DELETED',
  serverTimestamp: () => 'SERVER_TIME',
  updateDoc: (...args: unknown[]) => mockUpdateDoc(...args),
}));
jest.mock('@react-native-firebase/storage', () => ({
  getStorage: () => ({}),
  ref: (_storage: unknown, path: string) => path,
  putFile: (...args: unknown[]) => mockPutFile(...args),
  deleteObject: (path: string) => mockDeleteObject(path),
  getDownloadURL: async (path: string) => `https://photos/${path}`,
}));
jest.mock('@react-native-firebase/analytics', () => ({
  getAnalytics: () => ({}),
  logEvent: jest.fn(),
}));
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: () => {
      const context = {
        resize: () => context,
        renderAsync: async () => ({ saveAsync: async () => ({ uri: 'file:///small.jpg' }) }),
      };
      return context;
    },
  },
}));
jest.mock('expo-image-picker', () => ({
  CameraType: { front: 'front' },
  requestCameraPermissionsAsync: async () => ({ granted: mockGranted }),
  requestMediaLibraryPermissionsAsync: async () => ({ granted: mockGranted }),
  launchImageLibraryAsync: (options: unknown) => mockLibrary(options),
  launchCameraAsync: (options: unknown) => mockCamera(options),
}));

const SAFE_AREA = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
const at = { toMillis: () => 0 };
const PROFILE: UserProfile = {
  username: 'Gamer_1',
  usernameLower: 'gamer_1',
  ratingAvg: 0,
  ratingCount: 0,
  completedTrades: 0,
  createdAt: at,
  updatedAt: at,
};
const open = (profile: Partial<UserProfile> = {}) =>
  render(
    <SafeAreaProvider initialMetrics={SAFE_AREA}>
      <ToastProvider>
        <PictureScreen uid="me" profile={{ ...PROFILE, ...profile }} />
      </ToastProvider>
    </SafeAreaProvider>,
  );
const press = async (id: string) => {
  await act(async () => {
    await fireEvent.press(screen.getByTestId(id));
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  mockGranted = true;
  mockUpdateDoc.mockResolvedValue(undefined);
  mockPutFile.mockResolvedValue(undefined);
  mockDeleteObject.mockResolvedValue(undefined);
  mockLibrary.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///big.jpg' }] });
  mockCamera.mockResolvedValue({ canceled: true, assets: null });
});

it('starts with a character of their own', async () => {
  await open();
  expect(screen.getByTestId(`character-${avatarFor('me')}`).props.accessibilityState).toMatchObject(
    { selected: true },
  );
});

it('takes a character with one tap, and drops the photo it replaces', async () => {
  await open({ photoPath: 'avatars/me/0.jpg' });
  await press('character-panda');
  expect(mockUpdateDoc).toHaveBeenCalledWith('users/me', {
    avatar: 'panda',
    photoPath: 'DELETED',
    updatedAt: 'SERVER_TIME',
  });
  expect(mockDeleteObject).toHaveBeenCalledWith('avatars/me/0.jpg');
});

it('uploads a photo from the gallery, cropped, to the free place', async () => {
  await open({ photoPath: 'avatars/me/0.jpg' });
  await press('picture-library');
  expect(mockLibrary).toHaveBeenCalledWith(
    expect.objectContaining({ allowsEditing: true, aspect: [1, 1], exif: false }),
  );
  expect(mockPutFile).toHaveBeenCalledWith('avatars/me/1.jpg', 'file:///small.jpg', {
    contentType: 'image/jpeg',
  });
  expect(mockUpdateDoc).toHaveBeenCalledWith('users/me', {
    photoPath: 'avatars/me/1.jpg',
    updatedAt: 'SERVER_TIME',
  });
  expect(mockDeleteObject).toHaveBeenCalledWith('avatars/me/0.jpg');
});

it('changes nothing when the camera is closed, not allowed, or the upload fails', async () => {
  await open();
  await press('picture-camera');
  mockGranted = false;
  await press('picture-camera');
  expect(screen.getByText(/needs access/)).toBeTruthy();
  mockGranted = true;
  mockPutFile.mockRejectedValue(new Error('offline'));
  await press('picture-library');
  expect(mockUpdateDoc).not.toHaveBeenCalled();
  expect(screen.getByText(/Couldn’t save the picture/)).toBeTruthy();
});
