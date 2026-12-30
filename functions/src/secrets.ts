import { defineBoolean, defineSecret, defineString } from 'firebase-functions/params';

// Every server credential WeLoot uses, stored in Google Secret Manager (PRD §13).
// The Firebase CLI requires every secret declared in the deployed bundle to exist in the project, used or not, so
// credentials no function uses yet live in ./secrets.later.ts, which nothing imports.
// Set values with `npx firebase functions:secrets:set <NAME> -P <alias>`; for the emulator, put them in
// functions/.secret.local (git-ignored). Keep this list in sync with the README "Secrets" table.

// Sign in with Discord (#64). The client ID is public, so it's a plain parameter (functions/.env); it stays empty
// until the Discord application exists (docs/OWNER-TODO.md), and the function then answers "notConfigured".
export const DISCORD_CLIENT_ID = defineString('DISCORD_CLIENT_ID', { default: '' });
export const DISCORD_CLIENT_SECRET = defineSecret('DISCORD_CLIENT_SECRET');

// App Check (#38): when true, callables reject requests without a valid App Check token. Off by default so dev
// builds and sideloaded test APKs keep working; turn it on per project in functions/.env.<project> once the app's
// attestation is registered (docs/OWNER-TODO.md §11).
export const ENFORCE_APP_CHECK = defineBoolean('ENFORCE_APP_CHECK', { default: false });

// IGDB / Twitch (#12)
export const TWITCH_CLIENT_ID = defineSecret('TWITCH_CLIENT_ID');
export const TWITCH_CLIENT_SECRET = defineSecret('TWITCH_CLIENT_SECRET');

// Algolia admin key, for index writes only (#13). The app uses the public search-only key. The application ID is
// public: a plain parameter (functions/.env), empty until the Algolia app exists (docs/OWNER-TODO.md).
export const ALGOLIA_APP_ID = defineString('ALGOLIA_APP_ID', { default: '' });
export const ALGOLIA_ADMIN_KEY = defineSecret('ALGOLIA_ADMIN_KEY');
