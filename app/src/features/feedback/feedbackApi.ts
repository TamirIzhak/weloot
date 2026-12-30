import { getApp } from '@react-native-firebase/app';
import { getFunctions, httpsCallable } from '@react-native-firebase/functions';
import { getStorage, putFile, ref } from '@react-native-firebase/storage';
import Constants from 'expo-constants';
import { randomUUID } from 'expo-crypto';
import * as Device from 'expo-device';
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

import {
  feedbackPhotoPath,
  FIREBASE_REGION,
  type FeedbackAppInfo,
  type FeedbackInput,
  type FeedbackKind,
} from '@weloot/shared';

import { currentLanguage } from '@/i18n';

/** What helps to find a bug: the app, its update, and the phone. */
function appInfo(): FeedbackAppInfo {
  return {
    version: Constants.expoConfig?.version ?? '?',
    ...(Updates.updateId ? { update: Updates.updateId } : {}),
    os: `${Platform.OS} ${Platform.Version}`.slice(0, 40),
    ...(Device.modelName ? { device: Device.modelName.slice(0, 80) } : {}),
    language: currentLanguage(),
  };
}

/** Sends a message to the team (PRD §9-D). Screenshots need an account, so guests pass none. */
export async function sendFeedback({
  kind,
  text,
  contact,
  uid,
  photos,
}: {
  kind: FeedbackKind;
  text: string;
  contact: string;
  uid: string | undefined;
  photos: readonly string[];
}): Promise<void> {
  const photoIds = uid
    ? await Promise.all(
        photos.map(async (fileUri) => {
          const photoId = randomUUID().replaceAll('-', '').toLowerCase();
          const target = ref(getStorage(), feedbackPhotoPath(uid, photoId));
          await putFile(target, fileUri, { contentType: 'image/jpeg' });
          return photoId;
        }),
      )
    : [];
  const call = httpsCallable<FeedbackInput, { ok: true }>(
    getFunctions(getApp(), FIREBASE_REGION),
    'sendFeedback',
  );
  await call({
    kind,
    text,
    ...(contact ? { contact } : {}),
    ...(photoIds.length > 0 ? { photoIds } : {}),
    app: appInfo(),
  });
}

/** True when the person already sent as much as one day allows. */
export const isFeedbackLimit = (error: unknown) =>
  (error as { details?: { reason?: unknown } } | null)?.details?.reason === 'rateLimited';
