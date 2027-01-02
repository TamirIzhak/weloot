import { getAnalytics, logEvent } from '@react-native-firebase/analytics';

/** What a guest does on Home on the way to an account (owner, 2027-01-02). The rest is logged where they sign in. */
type HomeEvent =
  | { name: 'guest_home_seen' }
  /** The button: on the stage, or the one at the page's end. */
  | { name: 'guest_start_pressed'; from: StartFrom }
  | { name: 'guest_game_picked'; from: StartFrom };
export type StartFrom = 'top' | 'end';

export function track({ name, ...params }: HomeEvent) {
  try {
    logEvent(getAnalytics(), name as string, params);
  } catch {
    // Analytics must never block the flow.
  }
}

let seen = false;
/** Once each time the app runs. */
export function trackSeen() {
  if (seen) return;
  seen = true;
  track({ name: 'guest_home_seen' });
}
