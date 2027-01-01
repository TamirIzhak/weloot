import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Image } from 'expo-image';

const KEY = 'weloot.imagesOf';
/** The app never waits longer than this for it. */
const LONGEST_MS = 2000;

/**
 * Empties the phone's store of pictures once after a new version is installed. Android numbers the app's own pictures
 * anew in every build, and the store goes by that number: after installing over an older version it gave other pictures,
 * such as the old Wanted sign on Switch (owner, 2027-01-01). Builds also count up now (eas.json), which keeps them apart.
 */
export async function freshImages(): Promise<void> {
  const version = Constants.expoConfig?.version ?? '';
  const clear = async () => {
    if ((await AsyncStorage.getItem(KEY)) === version) return;
    if (await Image.clearDiskCache()) await AsyncStorage.setItem(KEY, version);
  };
  await Promise.race([
    clear().catch(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, LONGEST_MS)),
  ]);
}
