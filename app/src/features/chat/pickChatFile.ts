import { getStorage, putFile, ref } from '@react-native-firebase/storage';
import { randomUUID } from 'expo-crypto';
import { File } from 'expo-file-system';

import { chatFilePath, MESSAGE_FILE_NAME_MAX } from '@weloot/shared';

export type PickedFile = { uri: string; name: string; size: number; type: string };

/** One file of any kind from the phone; null when canceled. */
export async function pickFile(): Promise<PickedFile | null> {
  const picked = await File.pickFileAsync();
  if (picked.canceled) return null;
  const { uri, name, size, type } = picked.result;
  return {
    uri,
    // The end of a long name says what the file is.
    name: (name || 'file').slice(-MESSAGE_FILE_NAME_MAX),
    size,
    type: type || 'application/octet-stream',
  };
}

/** Uploads a file for a message, and returns its ID. Only the two people in the conversation can open it. */
export async function uploadChatFile(
  conversationId: string,
  me: string,
  file: PickedFile,
): Promise<string> {
  const fileId = randomUUID().replaceAll('-', '').toLowerCase();
  await putFile(ref(getStorage(), chatFilePath(conversationId, me, fileId)), file.uri, {
    contentType: file.type,
    // Always a download, never a page that opens in the browser. Storage Rules require it.
    contentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`,
  });
  return fileId;
}
