# Owner to-do

Things only the owner can do (accounts, developer apps, secrets, console switches, billing). The app builds and runs without them: each feature shows a clear "not configured" state until its item is done. Never paste secrets into chat; set them yourself with the commands below.

All steps are for the **dev** Firebase project (`development-1c64a`) unless noted. Repeat for staging/prod before launch.

## Sign-in (#64)

### 1. Google

1. Firebase console → **Authentication** → **Sign-in method** → **Add new provider** → **Google** → Enable, choose a support email, Save.
2. Tell Claude it's done. Claude then refreshes `google-services.json` in EAS and adds the public web client ID to `app/.env`.

### 2. Facebook

1. [developers.facebook.com](https://developers.facebook.com/apps) → **Create app** → use case **"Authenticate and request data from users with Facebook Login"** → name it "WeLoot".
2. In the app: **App settings → Basic**: copy the **App ID** (public) and **App secret** (secret).
3. Firebase console → **Authentication** → **Sign-in method** → **Facebook** → Enable, paste the App ID and App secret, and copy the **OAuth redirect URI** it shows.
4. Facebook app → **Facebook Login → Settings** → under **Valid OAuth Redirect URIs** add `https://development-1c64a.web.app/auth/facebook.html` and the Firebase redirect URI. **Client OAuth login** and **Web OAuth login** are on.
5. GitHub → **Settings → Secrets and variables → Actions → Variables** → `FACEBOOK_APP_ID` = the App ID (public). Don't share the secret.
6. Facebook app → **App settings → Basic → Add platform → Android**: package `com.weloot.app.dev`, class `com.weloot.app.dev.MainActivity`, and the key hash (GitHub → **Actions → Dev jobs → signing-key** prints it). Single sign-on on. Staging and production need their own.
7. Facebook app → **App settings → Advanced → Client token** → GitHub → **Settings → Secrets and variables → Actions → Secrets** → `FACEBOOK_CLIENT_TOKEN`. Needed before the next Android build.
8. Until the app is **Live** at Facebook, only people listed under its roles can sign in. Going live needs the privacy policy and data deletion addresses (`/legal/`).

### 3. Discord

1. [discord.com/developers/applications](https://discord.com/developers/applications) → **New Application** → "WeLoot".
2. **OAuth2** → **Redirects** → add `weloot://auth/discord` → Save. Copy the **Client ID** (public) and **Client Secret** (secret; "Reset Secret" if hidden).
3. Set the secret for deployed functions: `npx firebase functions:secrets:set DISCORD_CLIENT_SECRET -P dev`
4. The functions' own account needs **Service Account Token Creator** on itself, to sign people in (`scripts/cloud-setup.sh` does it). Without it sign-in fails after Discord said yes.
5. For the emulator: add `DISCORD_CLIENT_SECRET=<secret>` to `functions/.secret.local` (git-ignored).
6. Tell Claude the **Client ID** (public).

## Catalog and search (#12, #13)

### 4. IGDB (Twitch)

1. [dev.twitch.tv/console](https://dev.twitch.tv/console) (needs a Twitch account with 2FA) → **Register Your Application** → name "WeLoot", OAuth redirect `http://localhost`, category "Application Integration", client type **Confidential**.
2. Copy the **Client ID** and create a **Client Secret**.
3. `npx firebase functions:secrets:set TWITCH_CLIENT_ID -P dev` and `npx firebase functions:secrets:set TWITCH_CLIENT_SECRET -P dev`
4. For the emulator: add both as `NAME=value` lines to `functions/.secret.local`.
5. Before launch: IGDB commercial-use terms (OPEN-5).

### 5. Algolia

1. [algolia.com](https://www.algolia.com) → sign up → create an application (free **Build** plan), region closest to Israel (e.g. Europe).
2. **Settings → API Keys**: copy the **Application ID** and **Search-Only API Key** (both public) and the **Admin API Key** (secret).
3. `npx firebase functions:secrets:set ALGOLIA_ADMIN_KEY -P dev`, plus `ALGOLIA_ADMIN_KEY=...` in `functions/.secret.local`.
4. Tell Claude the Application ID and Search-Only key (both public). They go in `app/.env` and the EAS environments (`EXPO_PUBLIC_ALGOLIA_APP_ID`, `EXPO_PUBLIC_ALGOLIA_SEARCH_KEY`) and, for the functions, `ALGOLIA_APP_ID` in `functions/.env`.
5. The `games` index fills itself as games are written; to fill it right away, run a full catalog sync (README "Game catalog"). The same sync also applies both indexes' settings (`games` and `listings`), so run it once after setting up Algolia even if the catalog is already there. The `listings` index fills as listings are published or changed.

## Firebase project

### 6. Blaze plan for `dev`

Needed to deploy Cloud Functions and create the Storage bucket in the real dev project (the emulators work without it). Firebase console → ⚙️ → **Usage and billing** → **Modify plan** → Blaze. Then run the cloud setup (`docs/CLOUD.md`): it adds a shutoff at about $5 a month. In Firebase → Authentication → Settings → **SMS region policy**, allow only Israel, and add a test phone number under Sign-in method → Phone, so testing sends no paid messages. All costs: `docs/COSTS.md`.

## Before launch

### 7. Legal texts

Terms of Service and Privacy Policy in Hebrew and English (they must cover name, email, phone, saved addresses and promotional consent). Publish them at public URLs and put those in `app/.env` as `EXPO_PUBLIC_TERMS_URL` and `EXPO_PUBLIC_PRIVACY_URL` (`{lang}` in a URL becomes `en` or `he`); until then Settings shows "Coming soon". Bump `TOS_VERSION` when they change.

### 8. Support contacts

Set `EXPO_PUBLIC_SUPPORT_WHATSAPP` (international format without +) and `EXPO_PUBLIC_SUPPORT_EMAIL` in `app/.env` (and the EAS environments) so Settings → Support works.

### 9. Push notifications on iPhone

Android pushes work with the existing Firebase setup. For iOS: Apple Developer → Keys → create an **APNs** key (download the `.p8`, note the Key ID and Team ID) → Firebase console → Project settings → Cloud Messaging → Apple app configuration → upload it, for each project (dev, staging, prod). Only needed once the iOS app is built.

### 10. Shared links (App Links / Universal Links)

Shared links are `https://<project>.web.app/l/{id}` until a WeLoot domain is chosen (OPEN-12; set `EXPO_PUBLIC_SHARE_DOMAIN` then). For the links to open the app directly instead of the web page:

1. Android: `npx eas-cli@latest credentials -p android` (from `app/`) → copy the **SHA-256 fingerprint** of each build's signing key into `hosting/public/.well-known/assetlinks.json` (and add an entry per package: `com.weloot.app`, `.staging`, `.dev`).
2. iOS (once there's an Apple developer account): replace `TEAMID` in `hosting/public/.well-known/apple-app-site-association` with the Team ID.
3. Deploy Hosting with the functions: `npx firebase deploy --only hosting,functions -P dev` (and staging / prod).
   Until then links open the landing page, whose "Open in WeLoot" button still opens the app.

### 11. App Check (#38)

App Check proves calls come from the real WeLoot app. The app already sends tokens; nothing is enforced until you switch it on.

1. Firebase console → App Check → Apps, for each project:
   - **Android (staging, prod):** register with **Play Integrity**. It needs the app's SHA-256 fingerprint (`npx eas-cli@latest credentials -p android` from `app/`), and for Play Integrity to pass, the app must be installed from Google Play (an internal testing track is fine). Sideloaded APKs fail it.
   - **Android dev builds** use the **debug provider**: open the dev build once, find the line `Enter this debug secret into the allow list in the Firebase Console…` in `adb logcat` (or the Metro log), and add that token under App Check → Apps → ⋮ → Manage debug tokens. Never commit it.
   - **iOS (later):** register with App Attest.
2. Check the App Check metrics page: requests should show as **verified**.
3. Then enforce:
   - Callables: add `ENFORCE_APP_CHECK=true` to `functions/.env.<projectId>` and redeploy functions.
   - Firestore and Storage: App Check → APIs → Enforce.

   Start with dev, then prod once the Play build is live. Leave staging unenforced while its test builds are sideloaded.
