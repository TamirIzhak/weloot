import { getApp } from '@react-native-firebase/app';
import { getFunctions, httpsCallable } from '@react-native-firebase/functions';
import {
  AuthorizationStatus,
  deleteToken,
  getInitialNotification,
  getMessaging,
  getToken,
  hasPermission,
  onMessage,
  onNotificationOpenedApp,
  onTokenRefresh,
  requestPermission,
} from '@react-native-firebase/messaging';
import { PermissionsAndroid, Platform } from 'react-native';

import { FIREBASE_REGION } from '@weloot/shared';

import { clearNotifications } from '../../../modules/tray';

/** A push as the messaging SDK hands it over. */
export type RemoteMessage = Parameters<Parameters<typeof onMessage>[1]>[0];

// Push notifications on the device (PRD §10, #27): permission, this device's token (registered with a Cloud
// Function, since settings don't let clients write tokens), and where a tapped push leads.

const callable = (name: string) =>
  httpsCallable<{ token: string }, { ok: true }>(getFunctions(getApp(), FIREBASE_REGION), name);

const granted = (status: number) =>
  status === AuthorizationStatus.AUTHORIZED || status === AuthorizationStatus.PROVISIONAL;

/** Android 13+ asks separately for notifications. */
async function androidPermission(ask: boolean): Promise<boolean> {
  if (Platform.OS !== 'android' || Platform.Version < 33) return true;
  const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
  if (await PermissionsAndroid.check(permission)) return true;
  if (!ask) return false;
  return (await PermissionsAndroid.request(permission)) === PermissionsAndroid.RESULTS.GRANTED;
}

/**
 * Registers this device for pushes. With `ask`, the system permission prompt may appear: it's asked at moments
 * where a push obviously helps (after listing a game, the first game on the want list, an offer, a question, or an alert), not at launch.
 * Never throws: pushes are a convenience.
 */
export async function registerForPush(ask: boolean): Promise<boolean> {
  try {
    const messaging = getMessaging();
    const status = await hasPermission(messaging);
    let ok = granted(status);
    if (!ok && ask) ok = granted(await requestPermission(messaging));
    if (!ok || !(await androidPermission(ask))) return false;
    await callable('registerPushToken')({ token: await getToken(messaging) });
    return true;
  } catch {
    return false;
  }
}

/** The longest signing out waits for the account to forget this device. */
export const UNREGISTER_WAIT_MS = 5000;

/**
 * Before signing out: this device stops getting the account's pushes. The device's own token is dropped too, so that
 * holds even when the server can't be reached. Never throws, and never holds up signing out for long.
 */
export async function unregisterPush(): Promise<void> {
  const messaging = getMessaging();
  // The next person on this phone doesn't see them.
  clearNotifications();
  const forget = async () => {
    try {
      await callable('unregisterPushToken')({ token: await getToken(messaging) });
    } catch {
      // Dropping the token below is enough.
    }
    await deleteToken(messaging).catch(() => undefined);
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const enough = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, UNREGISTER_WAIT_MS);
  });
  await Promise.race([forget(), enough]);
  clearTimeout(timer);
}

/** Keeps the registration current when the push service rotates this device's token. */
export function watchTokenRefresh(): () => void {
  return onTokenRefresh(getMessaging(), (token) => {
    callable('registerPushToken')({ token }).catch(() => undefined);
  });
}

/** Where a push leads (the data the functions send). */
export type PushTarget =
  | { pathname: '/conversations/[id]'; params: { id: string } }
  | { pathname: '/listings/[id]'; params: { id: string } }
  | { pathname: '/swap/[listingId]'; params: { listingId: string } }
  | { pathname: '/me/[section]'; params: { section: 'library'; offer: string } };

export function targetOf(data: Record<string, unknown> | undefined): PushTarget | null {
  if (data?.type === 'conversation' && typeof data.conversationId === 'string') {
    return { pathname: '/conversations/[id]', params: { id: data.conversationId } };
  }
  if (data?.type === 'listing' && typeof data.listingId === 'string') {
    // A perfect match: its offer is ready to be sent.
    if (data.source === 'match')
      return { pathname: '/swap/[listingId]', params: { listingId: data.listingId } };
    return { pathname: '/listings/[id]', params: { id: data.listingId } };
  }
  // A game from a swap a while ago: straight to listing it.
  if (data?.type === 'library' && typeof data.game === 'string') {
    return { pathname: '/me/[section]', params: { section: 'library', offer: data.game } };
  }
  return null;
}

/**
 * Taps on pushes (app closed or in the background) open the right screen; pushes that arrive while the app is open
 * are handed to `onForeground` (shown as a toast), since the system doesn't display them then.
 */
export function watchPushes(
  open: (target: PushTarget, data: Record<string, unknown> | undefined) => void,
  onForeground: (message: RemoteMessage) => void,
): () => void {
  const messaging = getMessaging();
  const go = (message: RemoteMessage | null) => {
    const target = targetOf(message?.data);
    if (target) open(target, message?.data);
  };
  getInitialNotification(messaging).then(go, () => undefined);
  const offOpened = onNotificationOpenedApp(messaging, go);
  const offMessage = onMessage(messaging, async (message) => onForeground(message));
  return () => {
    offOpened();
    offMessage();
  };
}
