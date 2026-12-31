import type { ConfigContext, ExpoConfig } from 'expo/config';

// Build variants, selected by APP_VARIANT (set per profile in eas.json).
// Each variant has its own app ID so dev, staging and prod can be installed side by side,
// and its own Firebase project (see README "Firebase projects").
type Variant = 'development' | 'preview' | 'production';

// shareDomain: where shared links point (PRD W7). TODO(OPEN-12): the PRD default is each project's Firebase Hosting
// domain until a WeLoot domain is chosen; EXPO_PUBLIC_SHARE_DOMAIN overrides it. Changing it needs a new build.
const VARIANTS: Record<Variant, { name: string; appId: string; shareDomain: string }> = {
  development: {
    name: 'WeLoot Dev',
    appId: 'com.weloot.app.dev',
    shareDomain: 'development-1c64a.web.app',
  },
  preview: {
    name: 'WeLoot Staging',
    appId: 'com.weloot.app.staging',
    shareDomain: 'staging-d0c10.web.app',
  },
  production: { name: 'WeLoot', appId: 'com.weloot.app', shareDomain: 'weloot-c5fb2.web.app' },
};

function resolveVariant(value: string | undefined): Variant {
  if (value === undefined || value === '') return 'development';
  if (value in VARIANTS) return value as Variant;
  throw new Error(
    `Unknown APP_VARIANT "${value}". Expected one of: ${Object.keys(VARIANTS).join(', ')}`,
  );
}

const variant = resolveVariant(process.env.APP_VARIANT);

// English permission texts (the default). Hebrew ones are in ./locales/he.json.
const PERMISSIONS = {
  camera: 'WeLoot uses the camera to scan game barcodes and take photos of your games.',
  photos: 'WeLoot uses your photos so you can add pictures of the games you list.',
  location:
    'WeLoot uses your location to show games near you and to fill in your address when you post.',
};
const { name, appId } = VARIANTS[variant];
// Facebook's own SDK (#276). The token identifies the app, like its ID: it ends up in the installed app.
const facebook = {
  appID: process.env.EXPO_PUBLIC_FACEBOOK_APP_ID,
  clientToken: process.env.EXPO_PUBLIC_FACEBOOK_CLIENT_TOKEN,
};
const shareDomain = process.env.EXPO_PUBLIC_SHARE_DOMAIN || VARIANTS[variant].shareDomain;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name,
  slug: 'weloot',
  owner: 'tamiri',
  version: '0.8.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'weloot',
  userInterfaceStyle: 'dark',
  backgroundColor: '#180E0E',
  ios: {
    bundleIdentifier: appId,
    // Shared links open the game page in the app (Universal Links; the AASA file is in hosting/public).
    associatedDomains: [`applinks:${shareDomain}`],
    // GoogleService-Info.plist per variant is added when iOS builds start (needs an Apple developer account).
  },
  android: {
    package: appId,
    // Provided by EAS as a file environment variable; never committed (see README "Firebase config files").
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON,
    adaptiveIcon: {
      backgroundColor: '#2E1A14',
      foregroundImage: './assets/images/android-icon-foreground.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    // Shared links open the game page in the app (App Links; assetlinks.json is in hosting/public).
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        data: [{ scheme: 'https', host: shareDomain, pathPrefix: '/l/' }],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
    // Libraries may add these; WeLoot never records audio or tracks location in the background.
    blockedPermissions: [
      'android.permission.RECORD_AUDIO',
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      // Facebook's SDK is here to sign in only: no advertising ID.
      'com.google.android.gms.permission.AD_ID',
      'android.permission.ACCESS_ADSERVICES_AD_ID',
      'android.permission.ACCESS_ADSERVICES_ATTRIBUTION',
      'android.permission.ACCESS_ADSERVICES_CUSTOM_AUDIENCE',
      'android.permission.ACCESS_ADSERVICES_TOPICS',
    ],
  },
  web: {
    output: 'static',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    [
      'expo-splash-screen',
      {
        backgroundColor: '#180E0E',
        image: './assets/images/splash-icon.png',
        imageWidth: 160,
      },
    ],
    ['expo-build-properties', { ios: { useFrameworks: 'dynamic' } }],
    '@react-native-firebase/app',
    '@react-native-firebase/auth',
    '@react-native-firebase/analytics',
    '@react-native-firebase/crashlytics',
    '@react-native-firebase/app-check',
    '@react-native-firebase/messaging',
    // RTL: Hebrew layouts mirror via I18nManager (PRD §3.5, ADR 0002).
    ['expo-localization', { supportsRTL: true }],
    'expo-updates',
    // No yellow autofill overlay on Android text fields.
    './plugins/withNoAutofillHighlight',
    // Sign in with Google (#64). Android reads the OAuth client from google-services.json.
    '@react-native-google-signin/google-signin',
    // The chest beside a notification (#276).
    './plugins/withNotificationIcon',
    // Sign in with Facebook. Nothing is sent to Facebook until someone signs in with it.
    ...(facebook.appID && facebook.clientToken
      ? [
          [
            'react-native-fbsdk-next',
            {
              ...facebook,
              displayName: name,
              scheme: `fb${facebook.appID}`,
              isAutoInitEnabled: false,
              autoLogAppEventsEnabled: false,
              advertiserIDCollectionEnabled: false,
            },
          ] as [string, object],
        ]
      : []),
    // Barcode scanning (#14) and listing photos (#15); no audio anywhere.
    [
      'expo-camera',
      {
        cameraPermission: PERMISSIONS.camera,
        microphonePermission: false,
        recordAudioAndroid: false,
        barcodeScannerEnabled: true,
      },
    ],
    [
      'expo-image-picker',
      {
        photosPermission: PERMISSIONS.photos,
        cameraPermission: PERMISSIONS.camera,
        microphonePermission: false,
      },
    ],
    // Search results on a map (#146). The key ends up in the app, so Google limits it to this app's ID and signature.
    [
      'react-native-maps',
      { androidGoogleMapsApiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY ?? '' },
    ],
    // Browsing location and saved addresses (#66): foreground only.
    [
      'expo-location',
      {
        locationWhenInUsePermission: PERMISSIONS.location,
        isAndroidBackgroundLocationEnabled: false,
        isAndroidForegroundServiceEnabled: false,
        isIosBackgroundLocationEnabled: false,
      },
    ],
  ],
  // iOS permission texts per language (Android uses the system's own wording).
  locales: { en: './locales/en.json', he: './locales/he.json' },
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    shareDomain,
    appVariant: variant,
    eas: { projectId: '93b88dcd-9316-4815-bb20-44137f94f91d' },
  },
  // expo-updates needs these to be enabled; it's used to restart the app after a language change (release builds).
  updates: { url: 'https://u.expo.dev/93b88dcd-9316-4815-bb20-44137f94f91d' },
  runtimeVersion: { policy: 'appVersion' },
});
