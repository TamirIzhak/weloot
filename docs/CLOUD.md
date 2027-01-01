# Running WeLoot without a PC

| Part            | Where it runs                                                            |
| --------------- | ------------------------------------------------------------------------ |
| Code            | GitHub                                                                   |
| Backend         | Firebase project `development-1c64a` (`dev`)                             |
| App             | WeLoot Dev on the phone, `cloud` build: no dev server, updates by itself |
| Deploy, publish | GitHub Actions: **Deliver to dev**, after CI passes on `main`            |

The `cloud` build has the same app ID as the `development` build, so it replaces it on the phone. It always uses the real dev project, never the emulators.

## One-time setup

1. **Billing:** [Firebase console → Usage and billing](https://console.firebase.google.com/project/development-1c64a/usage/details) → choose **Blaze**. If it asks for a budget alert, any small amount is fine; the setup below adds the automatic shutoff.
2. **Keys to have ready:** an [Expo access token](https://expo.dev/settings/access-tokens), and the Twitch and Algolia keys (`docs/OWNER-TODO.md` 4 and 5). Discord and Google sign-in are optional and can be added later. Never paste keys into chat, issues or code.
3. **Run the setup:** open [Cloud Shell](https://shell.cloud.google.com/?project=development-1c64a) with the Google account that owns the project, and paste:

   ```bash
   git clone https://github.com/TamirIzhak/weloot && bash weloot/scripts/cloud-setup.sh
   ```

   It asks you to sign in to GitHub, asks for the keys (hidden as you type), and does the rest: the automatic $5 shutoff, photo storage, secrets, the deploy account and its GitHub key, then the first deploy and app build. It is safe to run again, for example to add a key you skipped.
4. **Install the app:** when the build finishes on [expo.dev](https://expo.dev/accounts/tamiri/projects/weloot/builds), open it on the phone and install.
5. **Load the game list** (needs the Twitch keys), once **Deliver to dev** is green: run the `load-games` job below.

If the very first deploy fails, wait a few minutes for Google to set up permissions, then GitHub → **Actions → Deliver to dev → Run workflow**.

### What it sets on GitHub

| Name                                                                                                                     | Kind     | For                                                      |
| ------------------------------------------------------------------------------------------------------------------------ | -------- | -------------------------------------------------------- |
| `FIREBASE_DEV_SERVICE_ACCOUNT`                                                                                           | Secret   | Deploys to the dev project. Never create one for prod    |
| `EXPO_TOKEN`                                                                                                             | Secret   | Builds and updates                                       |
| `DEPLOY_BACKEND`, `PUBLISH_APP`                                                                                          | Variable | `true` turns each half of **Deliver to dev** on          |
| `ALGOLIA_APP_ID`, `ALGOLIA_SEARCH_KEY`, `DISCORD_CLIENT_ID`, `FACEBOOK_APP_ID`, `GOOGLE_WEB_CLIENT_ID`, `TERMS_URL`, `PRIVACY_URL`          | Variable | Public app settings, copied to Expo before every publish |
| `ENFORCE_APP_CHECK`                                                                                                      | Variable | `true` turns on App Check for callables (OWNER-TODO §11) |

## Automatic shutoff

Google has no overall spending limit, so `scripts/billing-shutoff` adds one to the dev project: a monthly budget of about $5 (₪15 when the billing account is in shekels) called **WeLoot dev shutoff**, and a small function that disconnects billing when it is reached. Setup tests it without turning anything off. Google reports costs hours late, so the bill can end a little above the limit. Dev only: staging and prod get alerts, so a busy day doesn't take the live app down.

**When it fires**, Google emails about the budget, and server features and photos stop working. Google can delete resources of a project left without billing, so don't leave it off for long. To turn it back on:

1. Find out what cost money: [billing reports](https://console.cloud.google.com/billing).
2. Raise the **WeLoot dev shutoff** budget under **Budgets & alerts**, or wait for the next month. Otherwise it turns billing off again within hours.
3. Choose **Blaze** again in Firebase.

To check or repair it: `bash weloot/scripts/billing-shutoff/setup.sh` in Cloud Shell. To remove it, delete the `billing-shutoff` function, then the budget.

## Dev jobs

GitHub → **Actions → Dev jobs → Run workflow**, also from a phone:

- `check`: billing and the last spending report, functions, server build minutes used this month, game counts, and problems in the last day.
- `load-games`: loads new and changed games now instead of at 03:00, and reports how many there are.
- `photo-access`: lets the photo rules read listings, as `scripts/cloud-setup.sh` does. Without it every photo is refused. Once is enough.
- `app-build`: the last Android build on Expo: status, error and the end of the failed step.
- `test-data`: adds 12 test people around Israel (`Test_Noa`…) with 48 listings and want lists. Running it again adds nothing. Nobody answers their chats.
- `clear-test-data`: removes those people, their listings and want lists. Chats you started with them stay.
- `check-matches`: compares every stored match with the listings and want lists, repairs the wrong ones (run it after changing a matching rule: old matches don't follow by themselves), times how long a change on Wanted takes to reach the matches (between two test people), and counts failures of the matching functions. It prints numbers only. It reads the whole dev database once, a few thousand reads at most.

All but `app-build` (which reads from Expo) use the deploy account, on the dev project only. Test data must never reach staging or production (PRD §1.2). The results are public, so they show counts and error types, never messages or user data. Keep it that way when adding a job.

## Every day

1. Ask Claude for a change from the Claude app or claude.ai/code, in a session on this repository.
2. After it's merged, wait for **Deliver to dev** to turn green in the GitHub app.
3. Close WeLoot Dev completely and open it twice: the first start downloads the update, the second shows it.

A change to native dependencies or `app.config.ts` also needs a new **Build Android app (cloud)** run and a reinstall. Bump `version` in `app.config.ts` in that PR, so the new code isn't sent to the old app.
