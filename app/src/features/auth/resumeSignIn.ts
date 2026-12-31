import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { SIGN_IN_REASONS, useAuthGate, type SignInReason } from './authGate';

// Changing the language restarts the app, which closes the sign-in sheet. It's noted here, and opens again.

const KEY = 'weloot.resumeSignIn';
/** Longer ago than this isn't the restart anymore, e.g. when it failed. */
const FRESH_MS = 60_000;

export async function rememberSignIn(reason: SignInReason | null): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify({ at: Date.now(), reason }));
}

/** Whether the sheet was open before the restart, and why. Asking forgets it. */
export async function takeSignIn(): Promise<{ reason: SignInReason | null } | null> {
  const saved = await AsyncStorage.getItem(KEY);
  if (!saved) return null;
  await AsyncStorage.removeItem(KEY);
  const { at, reason } = JSON.parse(saved) as { at?: unknown; reason?: unknown };
  if (typeof at !== 'number' || Date.now() - at > FRESH_MS) return null;
  return { reason: SIGN_IN_REASONS.find((r) => r === reason) ?? null };
}

/** Opens the sign-in sheet again after a restart it was open before. */
export function ResumeSignIn() {
  const router = useRouter();
  useEffect(() => {
    takeSignIn().then(
      (open) => {
        if (!open) return;
        // What they were about to do is lost with the restart; the sheet's title isn't.
        if (open.reason) useAuthGate.getState().open(open.reason, () => undefined);
        router.push('/sign-in');
      },
      () => undefined,
    );
    // Once per start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
