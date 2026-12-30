import * as ImagePicker from 'expo-image-picker';

export type PhotoSource = 'camera' | 'library';

/** Photos from the camera (one) or the gallery (up to `limit`); none when canceled, null without permission. */
export async function pickPhotos(
  source: PhotoSource,
  limit: number,
): Promise<ImagePicker.ImagePickerAsset[] | null> {
  const permission =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return null;
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    quality: 1,
    exif: false,
    allowsMultipleSelection: source === 'library',
    selectionLimit: limit,
  };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  // Some phones ignore the limit.
  return result.canceled ? [] : result.assets.slice(0, limit);
}
