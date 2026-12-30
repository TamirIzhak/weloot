import { getApp } from '@react-native-firebase/app';
import { getAuth } from '@react-native-firebase/auth';

/** The development project (docs/CLOUD.md). Staging and production never get the switch, whatever the build. */
const DEVELOPMENT_PROJECT = 'development-1c64a';

export const canUseTestSignIn = () => getApp().options.projectId === DEVELOPMENT_PROJECT;

/**
 * Firebase's own setting for tests: signs in with the test phone numbers from the Firebase console without Google's
 * "are you human" check. Real numbers can't sign in while it's on, and no message is sent. Off again on every start.
 */
export function setTestSignIn(on: boolean) {
  if (!canUseTestSignIn()) return;
  getAuth().settings.appVerificationDisabledForTesting = on;
}

export const isTestSignInOn = () =>
  canUseTestSignIn() && getAuth().settings.appVerificationDisabledForTesting;
