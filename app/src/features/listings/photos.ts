import { getAnalytics, logEvent } from '@react-native-firebase/analytics';
import {
  deleteObject,
  getDownloadURL,
  getStorage,
  putFile,
  ref,
} from '@react-native-firebase/storage';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

// Listing photos (PRD W2): up to 6, resized to ≤1600 px on the long edge and re-encoded as JPEG ~0.8. Re-encoding
// writes a fresh file without the original EXIF, so no GPS or camera data leaves the phone. Storage Rules only
// accept the listing owner's JPEGs ≤ 5 MB at listings/{listingId}/{0-5}.jpg; a function then updates the listing.

export const MAX_PHOTOS = 6;
const MAX_EDGE = 1600;
const QUALITY = 0.8;

const THUMB_EDGE = 480;

export const photoPath = (listingId: string, slot: number) => `listings/${listingId}/${slot}.jpg`;

/** The small copy shown on cards: a tenth of the data of the full photo. */
export const thumbPath = (path: string) => path.replace(/\.jpg$/, '_s.jpg');

/** The first free slot (0–5) given the paths already used, or null when all six are taken. */
export function freeSlot(usedPaths: readonly string[]): number | null {
  for (let slot = 0; slot < MAX_PHOTOS; slot += 1) {
    if (!usedPaths.some((path) => path.endsWith(`/${slot}.jpg`))) return slot;
  }
  return null;
}

/** Resizes (long edge ≤ 1600) and re-encodes as JPEG without EXIF; returns the new local file URI. */
export async function preparePhoto(uri: string, width: number, height: number): Promise<string> {
  const context = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > MAX_EDGE) {
    context.resize(width >= height ? { width: MAX_EDGE } : { height: MAX_EDGE });
  }
  const image = await context.renderAsync();
  const result = await image.saveAsync({ compress: QUALITY, format: SaveFormat.JPEG });
  return result.uri;
}

async function prepareThumb(uri: string): Promise<string> {
  const image = await ImageManipulator.manipulate(uri).resize({ width: THUMB_EDGE }).renderAsync();
  const result = await image.saveAsync({ compress: QUALITY, format: SaveFormat.JPEG });
  return result.uri;
}

/**
 * Uploads a prepared photo to its slot, reporting progress from 0 to 1. Its small copy goes first: the full photo is
 * what makes the listing show it.
 */
export async function uploadPhoto(
  listingId: string,
  slot: number,
  fileUri: string,
  onProgress: (fraction: number) => void,
): Promise<void> {
  const path = photoPath(listingId, slot);
  const metadata = { contentType: 'image/jpeg' };
  await putFile(ref(getStorage(), thumbPath(path)), await prepareThumb(fileUri), metadata);
  const task = putFile(ref(getStorage(), path), fileUri, metadata);
  task.on('state_changed', (snapshot) => {
    if (snapshot.totalBytes > 0) onProgress(snapshot.bytesTransferred / snapshot.totalBytes);
  });
  await task;
  try {
    logEvent(getAnalytics(), 'photo_added', { slot });
  } catch {
    // Analytics must never block uploads.
  }
}

export async function deletePhoto(path: string): Promise<void> {
  await deleteObject(ref(getStorage(), path));
  // A small copy left behind is never shown, and goes with the listing.
  await deleteObject(ref(getStorage(), thumbPath(path))).catch(() => undefined);
}

export function photoUrl(path: string): Promise<string> {
  return getDownloadURL(ref(getStorage(), path));
}
