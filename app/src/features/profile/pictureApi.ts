import {
  deleteField,
  doc,
  getFirestore,
  serverTimestamp,
  updateDoc,
} from '@react-native-firebase/firestore';
import { deleteObject, getStorage, putFile, ref } from '@react-native-firebase/storage';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { nextPhotoSlot, profilePhotoPath, type AvatarKey } from '@weloot/shared';

import type { PhotoSource } from '@/features/listings/pickPhotos';

/** Shown at 120 points at most. */
const PHOTO_EDGE = 512;

const profileDoc = (uid: string) => doc(getFirestore(), 'users', uid);

/** The photo it replaces. One left behind is overwritten by the next, and goes with the account. */
const forget = (path: string | undefined) =>
  path ? deleteObject(ref(getStorage(), path)).catch(() => undefined) : undefined;

/** A ready-made character, instead of whatever was there. */
export async function chooseCharacter(
  uid: string,
  avatar: AvatarKey,
  oldPhoto: string | undefined,
): Promise<void> {
  await updateDoc(profileDoc(uid), {
    avatar,
    photoPath: deleteField(),
    updatedAt: serverTimestamp(),
  });
  await forget(oldPhoto);
}

/** A photo from the camera or the gallery, cropped by the user to a circle; undefined when canceled, null without permission. */
export async function pickProfilePhoto(source: PhotoSource): Promise<string | null | undefined> {
  const permission =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return null;
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    quality: 1,
    exif: false,
    allowsEditing: true,
    aspect: [1, 1],
    shape: 'oval',
    cameraType: ImagePicker.CameraType.front,
  };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  return result.canceled ? undefined : result.assets[0]?.uri;
}

/** Makes it small (without location or camera data), uploads it and shows it on the profile. */
export async function savePhoto(
  uid: string,
  fileUri: string,
  oldPhoto: string | undefined,
): Promise<void> {
  const image = await ImageManipulator.manipulate(fileUri)
    .resize({ width: PHOTO_EDGE, height: PHOTO_EDGE })
    .renderAsync();
  const small = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  const path = profilePhotoPath(uid, nextPhotoSlot(oldPhoto));
  await putFile(ref(getStorage(), path), small.uri, { contentType: 'image/jpeg' });
  await updateDoc(profileDoc(uid), { photoPath: path, updatedAt: serverTimestamp() });
  await forget(oldPhoto);
}
