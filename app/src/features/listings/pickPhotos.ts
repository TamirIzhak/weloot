import * as ImagePicker from 'expo-image-picker';

export type PhotoSource = 'camera' | 'library';

/** Photos from the camera (one) or the gallery (up to `limit`); none when canceled, null without permission for the camera. */
export async function pickPhotos(
  source: PhotoSource,
  limit: number,
): Promise<ImagePicker.ImagePickerAsset[] | null> {
  // The phone's own gallery screen hands over only what was picked, so it needs no permission.
  if (source === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted)
    return null;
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
