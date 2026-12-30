import { getStorage, putFile, ref } from '@react-native-firebase/storage';
import { randomUUID } from 'expo-crypto';

import { chatPhotoPath } from '@weloot/shared';

/**
 * Uploads prepared photos (JPEG, without location data) for a message, and returns their IDs. Storage Rules let only
 * the two people in the conversation open them.
 */
export function uploadChatPhotos(
  conversationId: string,
  me: string,
  fileUris: readonly string[],
): Promise<string[]> {
  return Promise.all(
    fileUris.map(async (fileUri) => {
      const photoId = randomUUID().replaceAll('-', '').toLowerCase();
      const target = ref(getStorage(), chatPhotoPath(conversationId, me, photoId));
      await putFile(target, fileUri, { contentType: 'image/jpeg' });
      return photoId;
    }),
  );
}
