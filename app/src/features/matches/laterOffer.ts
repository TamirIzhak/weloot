import { AppState } from 'react-native';

/** How long an offer can be taken back: as long as its message is up. */
export const OFFER_WAITS_MS = 7000;

let waiting: { timer: ReturnType<typeof setTimeout>; send: () => void } | null = null;

const sendNow = () => {
  if (!waiting) return;
  const { timer, send } = waiting;
  clearTimeout(timer);
  waiting = null;
  send();
};

// Android may close an app that's left: what the user sent goes out first.
AppState.addEventListener('change', (state) => {
  if (state !== 'active') sendNow();
});

/** Sends in a moment, so it can still be taken back with what this gives. A second one sends the first. */
export function sendLater(send: () => void): () => void {
  sendNow();
  const mine = { timer: setTimeout(sendNow, OFFER_WAITS_MS), send };
  waiting = mine;
  return () => {
    if (waiting !== mine) return;
    clearTimeout(mine.timer);
    waiting = null;
  };
}
