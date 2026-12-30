# Running WeLoot without a PC

| Part            | Where it runs                                                            |
| --------------- | ------------------------------------------------------------------------ |
| Code            | GitHub                                                                   |
| Backend         | Firebase project `development-1c64a` (`dev`)                             |
| App             | WeLoot Dev on the phone, `cloud` build: no dev server, updates by itself |
| Deploy, publish | GitHub Actions: **Deliver to dev**, after CI passes on `main`            |

The `cloud` build has the same app ID as the `development` build, so it replaces it on the phone. It always uses the real dev project, never the emulators.

## One-time setup

Everything here works in a browser. Never paste keys into chat, issues or code.

### 1. App

1. [expo.dev](https://expo.dev) → account settings → **Access tokens** → create one.
2. GitHub repo → **Settings → Secrets and variables → Actions** → **Secrets** → add `EXPO_TOKEN`.
3. Same page, **Variables** → add `PUBLISH_APP` = `true`.
4. expo.dev → project `weloot` → **Environment variables** → environment **development**: add the public `EXPO_PUBLIC_*` values that were in `app/.env`. `EXPO_PUBLIC_USE_EMULATORS` isn't needed.
5. GitHub → **Actions → Build Android app (cloud) → Run workflow**. When the build finishes on expo.dev, open it on the phone and install.

### 2. Backend

1. Firebase console → dev project → upgrade to **Blaze** and set a budget alert.
2. **Storage → Get started** → location `me-west1`. The location can't be changed later.
3. [Secret Manager](https://console.cloud.google.com/security/secret-manager?project=development-1c64a) → create the four secrets below. All must exist or the deploy fails. Without a Discord app, use the value `not-set` for its secret: the feature stays off while `DISCORD_CLIENT_ID` is empty. The same goes for `ALGOLIA_ADMIN_KEY` while `ALGOLIA_APP_ID` is empty. Twitch needs real values, or every catalog sync fails.
   - `TWITCH_CLIENT_ID`
   - `TWITCH_CLIENT_SECRET`
   - `ALGOLIA_ADMIN_KEY`
   - `DISCORD_CLIENT_SECRET`
4. Create the deploy account: open [Cloud Shell](https://shell.cloud.google.com/?project=development-1c64a) and run

   ```bash
   P=development-1c64a
   SA=github-deploy@$P.iam.gserviceaccount.com
   gcloud services enable cloudfunctions.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
     run.googleapis.com eventarc.googleapis.com pubsub.googleapis.com cloudscheduler.googleapis.com \
     secretmanager.googleapis.com cloudbilling.googleapis.com --project $P
   gcloud iam service-accounts create github-deploy --project $P
   for R in firebase.admin cloudfunctions.admin run.admin cloudscheduler.admin secretmanager.admin \
     iam.serviceAccountUser artifactregistry.reader resourcemanager.projectIamAdmin serviceusage.serviceUsageAdmin; do
     gcloud projects add-iam-policy-binding $P --member "serviceAccount:$SA" --role "roles/$R" --condition=None -q
   done
   gcloud iam service-accounts keys create key.json --iam-account $SA
   cat key.json
   ```

5. Copy the whole JSON into the GitHub secret `FIREBASE_DEV_SERVICE_ACCOUNT`, then delete it: `rm key.json`. This key controls the dev project only. Don't create one for prod.
6. GitHub **Variables**: `DEPLOY_BACKEND` = `true`, plus `ALGOLIA_APP_ID` and `DISCORD_CLIENT_ID` if you have them. `ENFORCE_APP_CHECK` = `true` turns on App Check for callables (OWNER-TODO §11); it is off by default.
7. GitHub → **Actions → Deliver to dev → Run workflow**. The very first functions deploy may fail while Google sets up permissions; run it again after a few minutes.
8. Tell Google to delete old build images. Until this is set, every deploy ends with "could not set up cleanup policy", even though the functions were deployed. In Cloud Shell, after the first deploy has created the `gcf-artifacts` repository:

   ```bash
   echo '[{"name":"firebase-functions-cleanup","action":{"type":"Delete"},"condition":{"tagState":"any","olderThan":"1d"}}]' > policy.json
   gcloud artifacts repositories set-cleanup-policies gcf-artifacts --project development-1c64a \
     --location me-west1 --policy policy.json --no-dry-run
   ```

   Then run **Deliver to dev** again; it should be green.
9. Fill the game catalog: Cloud Shell → `gcloud scheduler jobs list --location me-west1` lists the nightly sync, which can be run right away with `gcloud scheduler jobs run <job> --location me-west1`.

## Every day

1. Ask Claude for a change from the Claude app or claude.ai/code, in a session on this repository.
2. After it's merged, wait for **Deliver to dev** to turn green in the GitHub app.
3. Close WeLoot Dev completely and open it twice: the first start downloads the update, the second shows it.

A change to native dependencies or `app.config.ts` also needs a new **Build Android app (cloud)** run and a reinstall. Bump `version` in `app.config.ts` in that PR, so the new code isn't sent to the old app.
