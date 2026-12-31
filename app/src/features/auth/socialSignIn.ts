import { getAnalytics, logEvent } from '@react-native-firebase/analytics';
import { getApp } from '@react-native-firebase/app';
import {
  FacebookAuthProvider,
  getAdditionalUserInfo,
  getAuth,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithCustomToken,
} from '@react-native-firebase/auth';
import { getFunctions, httpsCallable } from '@react-native-firebase/functions';
import {
  GoogleSignin,
  isErrorWithCode,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { AuthRequest, ResponseType } from 'expo-auth-session';
import { getCustomTabsSupportingBrowsersAsync, openAuthSessionAsync } from 'expo-web-browser';

import {
  DISCORD_REDIRECT_URI,
  FIREBASE_REGION,
  type DiscordSignInInput,
  type DiscordSignInResult,
} from '@weloot/shared';

import { shareDomain } from '@/features/share/share';

// Sign in with Google, Facebook or Discord (PRD W1). Each provider's public ID comes from app/.env; a method whose
// ID is missing isn't offered (in development it shows as "not set up yet", see docs/OWNER-TODO.md).

export type SocialMethod = 'google' | 'facebook' | 'discord';
export const SOCIAL_METHODS: readonly SocialMethod[] = ['google', 'facebook', 'discord'];

const PROVIDER_IDS: Record<SocialMethod, string> = {
  google: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '',
  facebook: process.env.EXPO_PUBLIC_FACEBOOK_APP_ID ?? '',
  discord: process.env.EXPO_PUBLIC_DISCORD_CLIENT_ID ?? '',
};

export function isMethodConfigured(method: SocialMethod): boolean {
  return PROVIDER_IDS[method] !== '';
}

/** The user backed out of the provider's screen: not an error, nothing to show. */
export class SignInCancelled extends Error {
  constructor() {
    super('Sign-in cancelled');
    this.name = 'SignInCancelled';
  }
}

const failure = (code: string) => Object.assign(new Error(code), { code });

async function googleCredential() {
  GoogleSignin.configure({ webClientId: PROVIDER_IDS.google });
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    if (response.type !== 'success') throw new SignInCancelled();
    if (!response.data.idToken) throw failure('weloot/provider-failed');
    return GoogleAuthProvider.credential(response.data.idToken);
  } catch (error) {
    if (isErrorWithCode(error)) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED || error.code === statusCodes.IN_PROGRESS)
        throw new SignInCancelled();
      if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE)
        throw failure('weloot/play-services');
    }
    throw error;
  }
}

/** Runs a browser OAuth request and returns its parameters; backing out or a provider error throws. */
async function authorize(request: AuthRequest, authorizationEndpoint: string) {
  const result = await request.promptAsync({ authorizationEndpoint });
  if (result.type === 'success') return result.params;
  if (result.type === 'error') throw failure('weloot/provider-failed');
  throw new SignInCancelled();
}

/** Where our own page sends Facebook's answer on to (hosting/public/auth/facebook.html). */
const FACEBOOK_RETURN = 'weloot://authorize';

/**
 * The browser to open, by name. Without one Android gives a facebook.com address to the Facebook app, which can't show
 * the login page ("Trouble Loading", owner's phone, 2026-12-31).
 */
async function browser() {
  try {
    const found = await getCustomTabsSupportingBrowsersAsync();
    const name =
      found.preferredBrowserPackage ?? found.defaultBrowserPackage ?? found.browserPackages[0];
    return name ? { browserPackage: name } : {};
  } catch {
    // Only Android has a choice.
    return {};
  }
}

/**
 * Facebook only sends people back to an https address on its list, so it goes to a page on our site, which passes
 * the answer on to the app. The request checks that the answer belongs to it (`state`).
 */
async function facebookCredential() {
  const request = new AuthRequest({
    clientId: PROVIDER_IDS.facebook,
    scopes: ['public_profile', 'email'],
    redirectUri: `https://${shareDomain()}/auth/facebook.html`,
    responseType: ResponseType.Token,
    usePKCE: false,
    // The page for phones: without it the buttons are too small to press (owner, 2026-12-31).
    extraParams: { display: 'touch' },
  });
  const url = await request.makeAuthUrlAsync({
    authorizationEndpoint: 'https://www.facebook.com/v21.0/dialog/oauth',
  });
  const session = await openAuthSessionAsync(url, FACEBOOK_RETURN, await browser());
  if (session.type !== 'success') throw new SignInCancelled();
  const result = request.parseReturnUrl(session.url);
  if (result.type === 'error') {
    // Backed out on Facebook's own screen.
    if (result.params.error_reason === 'user_denied') throw new SignInCancelled();
    throw failure('weloot/provider-failed');
  }
  if (result.type !== 'success' || !result.params.access_token)
    throw failure('weloot/provider-failed');
  return FacebookAuthProvider.credential(result.params.access_token);
}

/** Discord isn't a Firebase provider: the `discordSignIn` function turns the OAuth code into a custom token. */
async function discordToken(): Promise<DiscordSignInResult> {
  const request = new AuthRequest({
    clientId: PROVIDER_IDS.discord,
    scopes: ['identify', 'email'],
    redirectUri: DISCORD_REDIRECT_URI,
    responseType: ResponseType.Code,
    usePKCE: true,
  });
  const params = await authorize(request, 'https://discord.com/oauth2/authorize');
  if (!params.code || !request.codeVerifier) throw failure('weloot/provider-failed');
  const call = httpsCallable<DiscordSignInInput, DiscordSignInResult>(
    getFunctions(getApp(), FIREBASE_REGION),
    'discordSignIn',
  );
  const { data } = await call({
    code: params.code,
    codeVerifier: request.codeVerifier,
    redirectUri: DISCORD_REDIRECT_URI,
  });
  return data;
}

/**
 * Signs in with a social provider. Auth state then changes and the sign-in sheet moves on (profile setup on a
 * first sign-in). Throws `SignInCancelled` when the user backs out.
 */
export async function signInWithMethod(method: SocialMethod): Promise<{ isNewUser: boolean }> {
  const auth = getAuth();
  let isNewUser: boolean;
  if (method === 'discord') {
    const result = await discordToken();
    await signInWithCustomToken(auth, result.token);
    isNewUser = result.isNewUser;
  } else {
    const credential = method === 'google' ? await googleCredential() : await facebookCredential();
    const userCredential = await signInWithCredential(auth, credential);
    isNewUser = getAdditionalUserInfo(userCredential)?.isNewUser ?? false;
  }
  if (isNewUser) {
    try {
      logEvent(getAnalytics(), 'user_registered', { method });
    } catch {
      // Analytics must never block sign-in.
    }
  }
  return { isNewUser };
}
