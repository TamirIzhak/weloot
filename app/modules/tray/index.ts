import { requireOptionalNativeModule } from 'expo';

const Tray = requireOptionalNativeModule<{ clear: (tag: string | null) => void }>('Tray');

/**
 * Takes the app's notifications off the phone, and with them the count on its icon: a conversation's (its ID is their
 * tag), or all of them. Never throws: it's only tidying up.
 */
export function clearNotifications(tag?: string) {
  try {
    Tray?.clear(tag ?? null);
  } catch {
    // They stay until they're tapped or swiped away.
  }
}
