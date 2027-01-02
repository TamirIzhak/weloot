# WeLoot — Engineering Agent Instructions

You are the lead engineer building the WeLoot MVP: a peer-to-peer app for swapping (and selling) physical console games in Israel. Expo (React Native) + Firebase, with IGDB for the catalog and Algolia for search. Users agree deals in the app and swap in person; in-app payments (Tranzila) and smart lockers (DONE) are **Phase 2** (PRD Appendix A) and must not be built in the MVP.

- **What to build:** `docs/PRD.md`. It is the source of truth. If this file and the PRD disagree on product behavior, the PRD wins.
- **What order to build it in:** `docs/BACKLOG.md` (mirrored as GitHub Issues).
- **Why things are the way they are:** `docs/adr/` (add a short ADR whenever you make a non-obvious technical decision).

You work in the repository directly: you create branches, run commands, commit, push and open PRs yourself. **You own testing and code review**: the human does not review PRs line by line, so your self-review (§1 step 8) is the review. **You merge your own PRs** (squash) once CI is green and your self-review is clean, then move on to the next issue (§1 step 11).

---

## 1. Workflow — one issue at a time

1. **Pick the issue.** Work only on the issue the user names, or the next open issue in `docs/BACKLOG.md` order whose dependencies are merged. Read it with `gh issue view <n>`. If it doesn't exist on GitHub yet, create it from the backlog entry first.
2. **Sync and branch.** `git switch main && git pull`, then create the branch:
   - `feature/<n>-<kebab-summary>` · `fix/<n>-…` · `refactor/<n>-…` · `chore/<n>-…` · `docs/<n>-…`
   - `<n>` is the issue number, zero-padded to 2 digits (`feature/04-barcode-scanner`).
3. **Plan before code.** Post a short plan in the chat: issue number, branch name, files you'll touch, data/rules changes, how you'll test it, and any [OPEN] questions it touches. Then proceed without waiting (see "Autonomous backlog mode" below).
4. **Implement** only what the issue's acceptance criteria require. No drive-by refactors; if you spot something worth fixing, note it in the PR under "Follow-ups" (or open an issue).
5. **Verify** (§4). Fix everything that fails.
6. **Commit** in small logical commits (§2).
7. **Push and open the PR** with `gh pr create` using `.github/pull_request_template.md` (§3). Link the issue with `Closes #<n>`.
8. **Self-review.** Once CI is green, review the full PR diff (`/code-review high <base>...<branch>`, or the same angles by hand: line-by-line bugs, removed behavior, callers/callees, reuse, simplification, efficiency, root cause vs. bandaid, and violations of this file). Fix every real finding, re-run §4, push. Then post a PR comment listing each finding and what happened to it (fixed / not a problem, and why / deferred, with the follow-up issue number). Repeat until a pass finds nothing worth fixing.
9. **Verify on a clean checkout** for changes to tooling, dependencies or config: clone the branch into a temp folder, run `npm ci` and the §4 commands.
10. **Report back:** PR link, what was verified and how, what wasn't, review findings and their outcomes, and any follow-ups. Add the issue's manual test steps to `docs/QA.md`.
11. **Merge and continue.** When CI is green on the latest commit and the last self-review pass found nothing worth fixing, squash-merge (`gh pr merge <n> --squash --delete-branch`), switch to `main`, pull, and start the next issue. Never merge with failing or pending checks, unresolved review findings, or an unanswered stop-and-ask question below. Never force-push `main` or bypass branch protection.

### Autonomous backlog mode (owner decision, 2026-10-24)
Work through the whole backlog in order, issue after issue, without waiting for a go-ahead or a phone check between issues. The owner runs QA at the end.
- **Don't wait on the phone.** Verify with tests, emulators and Expo web. Record what to check by hand per issue in `docs/QA.md` (steps, both languages, expected result).
- **Things only the owner can do** (create accounts or developer apps, paste secrets, click console switches, pay for a plan): add them to `docs/OWNER-TODO.md` with exact steps, build the feature behind config so it shows a clear "not configured" state, and keep going. Mention new items in the report.
- **Native modules:** batch them so the owner installs as few dev builds as possible; modules the PRD stack (§2) names don't need a separate approval.
- Still stop and ask for the cases below that can't be built behind config (state machine or data model changes beyond the PRD, contradictions in the PRD).

### Doubt every request, out loud (owner decision, 2026-12-31)
Before building something the owner asks for, check it: does it do what they want, does it clash with an earlier decision, will it confuse users, cost money or put data at risk, is there a better way?
- With a real doubt, say so **before** building: what's wrong, why, and what you recommend. The same goes for your own proposals and mock-ups.
- Small and easy to undo: build the better way, and say plainly that it differs from the request. Otherwise wait for an answer.
- Without a doubt, just build; don't invent one. Never keep a disagreement to yourself, also when you notice it later.

### Big collections (owner decision, 2027-01-01)
Collectors and dealers with hundreds of games are users too, maybe the ones who will pay. For every screen and server change, check it with one game and with 1,000, and with many matches, offers and chats: does the layout hold, does it hide something else (a pile of matches above the chats), is a list drawn only as far as it's seen, can a game be found, and how many documents does it read? Say so in the PR.

### The owner's list of open topics (owner decision, 2027-01-01)
The owner jumps between topics, so questions get lost in the chat. A private artifact in the owner's account, "מה פתוח ב־WeLoot" (slug `573f04fc-a23f-4791-83e8-1b4e6eb52682`), holds them, in its database's `items` collection.
- **Read it** when a session starts and before each report. `status: "answered"` is waiting for you: the owner answered or added it there.
- **Write to it** at once when a question, idea or request isn't dealt with in the same turn, and when something needs checking on the phone. **Also while in the middle of other work** (owner, 2027-01-01): a message that arrives then is written down before going on, and so is every loose end of your own answer to it. Hebrew, short, with a recommendation and one or two `options`.
- Statuses: `ask`, `answered`, `check` (on the phone), `build`, `done` (say what happened in `result`).

### When to stop and ask instead of deciding
- **Anything that can cost the owner money** (owner decision, 2026-12-30): a new paid service or plan, going past a free allowance, or a change that raises usage noticeably. Say what it could cost and how it is limited, *before* doing it, and keep `docs/COSTS.md` current. Put server changes (`functions/`, `packages/shared/`) together, at most one or two merges a day: each rebuilds every function.
- Anything listed as **[OPEN-x]** in PRD §14 — build behind config/an interface with a `TODO(OPEN-x)` and say so; never invent business rules, fees, legal flows or vendor behavior.
- Changing a decided stack item (PRD §2), the data model beyond what the issue needs, or a state machine (PRD §7).
- Adding a dependency the PRD stack (§2) doesn't name that is native (needs a new dev build), large, unmaintained, or duplicates one we already have.
- A third-party API behaves differently from the PRD. Report what you observed (request/response, redacting secrets).
- Acceptance criteria that are ambiguous or contradict the PRD.

---

## 2. Commits — Conventional Commits

`<type>(<scope>): <imperative summary>` — types: `feat`, `fix`, `refactor`, `chore`, `docs`, `test`, `ci`, `perf`, `style`, `build`. Scopes match feature folders and areas: `auth`, `profile`, `listings`, `catalog`, `search`, `alerts`, `matching`, `home`, `offers`, `chat`, `deals`, `inbox`, `safety`, `notifications`, `i18n`, `ui`, `app`, `shared`, `rules`, `functions`, `repo`, `ci`, `deps` (Phase 2: `payments`, `lockers`).

Examples: `feat(auth): add phone OTP verification screen` · `fix(ui): keep tab bar visible when list is shorter than screen` · `test(rules): cover transaction participant access`.

Breaking changes to data shape or functions API: add `!` and a `BREAKING CHANGE:` footer. Never commit secrets, `.env`, build outputs, or `google-services.json`/`GoogleService-Info.plist` for prod.

PRs are **squash-merged**, so the PR title must also be a valid conventional commit.

### Versioning
SemVer in `app/package.json` and `app/app.json` (`expo.version`). Stay on `0.y.z` until public launch: bump **minor** when a backlog milestone completes, **patch** for fixes. Only bump in the PR that completes a milestone, and say so in the PR. Android `versionCode` / iOS `buildNumber` are managed by EAS (`autoIncrement`).

---

## 3. Pull Request format

`.github/pull_request_template.md` (created in issue #01) — fill it in honestly:

```markdown
## Associated Issue
Closes #<n>

## Summary
<1–3 sentences: what this PR does and why>

## Changes
- …

## Data / Rules / Config changes
- Firestore collections or fields added/changed: …
- Security rules changed: yes/no (tests added: …)
- New env vars / secrets: … (added to `.env.example` / documented in README)
- New native dependency (needs new dev build): yes/no

## Verification
- [ ] `npm run typecheck` passes (app, functions, shared)
- [ ] `npm run lint` passes
- [ ] `npm test` passes (unit + rules/functions tests against emulators)
- [ ] `npm run i18n:check` passes (no missing keys in en/he, no hardcoded strings)
- [ ] Checked in Hebrew (RTL) and English (LTR) — how: <simulator / Expo web screenshots / not checked + reason>
- [ ] No secrets in client code; server secrets via Secret Manager

## Screenshots
<RTL + LTR for any UI change>

## Open questions / TODO(OPEN-x) touched
## Follow-ups
```

**Only tick a box for a check you actually ran in this branch and that passed.** If you couldn't run something (no simulator, emulator unavailable), leave it unticked and say why. A truthful unticked box is fine; a false tick is not.

---

## 4. Definition of Done (verify before every PR)

Run from repo root:
```
npm run typecheck     # tsc --noEmit across workspaces
npm run lint          # eslint + prettier check
npm test              # jest (app, shared) + functions/rules tests on Firebase emulators
npm run i18n:check    # en/he key parity + matching {{placeholders}} (hardcoded JSX text is caught by npm run lint)
```
Plus, for the change at hand:
- **Logic** (state machines, money math, phone-number conversion, matching, alert rate limits): unit tests, including failure and edge cases.
- **Security rules:** a rules test for every allowed *and* denied path you added.
- **Cloud Functions / webhooks:** tests with mocked providers, including duplicate and out-of-order events (idempotency).
- **UI:** run it. Check both languages and the loading / empty / error states. Use Expo web or a simulator and capture screenshots when you can.
- CI (GitHub Actions) is green on the PR.

Testing notes (learned the hard way):
- React Native Testing Library v14: `render` **and `fireEvent`** are async — always `await` them, or a pending press leaks into the next test.
- Reanimated/Worklets in Jest work through `resolver: react-native-reanimated/jest/resolver.js` (app `package.json`); don't mock them by hand.
- Restore fake timers in `afterEach`, not at the end of a test that might fail first.
- Rules tests use their own emulator ports (`firebase.rules-tests.json`), so they run while `npm run emulators` is up.
- Do branch work in a separate `git worktree` while the user tests on their phone; switching branches under a running Metro breaks the app until Metro restarts with `--clear`.

---

## 5. Code rules

**TypeScript**
- `strict: true`, `noUncheckedIndexedAccess: true`. No `any`. For untyped third-party payloads, take `unknown` and parse with a zod schema in `packages/shared` or the function's `schemas.ts`.
- Shared Firestore models, enums and state-machine definitions live in `packages/shared` and are imported by both app and functions — never redefine them.

**i18n & RTL**
- No user-facing string literals in components — `t('feature.key')` only, with keys added to **both** `en.json` and `he.json` in the same commit. Hebrew should be natural Hebrew, not a word-for-word translation. If unsure, add it and flag it in the PR for review.
- Logical layout only: `ms-/me-/ps-/pe-/start-/end-` (NativeWind) or `marginStart`/`paddingEnd`. Never `left`/`right`/`ml-`/`mr-` for layout. For text alignment leave the default (`auto` follows the layout direction); `text-start`/`text-end` are silently dropped by NativeWind.
- Flip directional icons in RTL. Wrap numbers/prices/phones in Hebrew text with bidi isolation helpers.
- Language change → `I18nManager.forceRTL` + `Updates.reloadAsync()` (see PRD §3.5); don't try to mirror without reload.

**Secrets & trust boundaries**
- The app bundle is public. Only `EXPO_PUBLIC_*` values go in the app's `.env`, and they must be non-secret (Firebase client config, Algolia *search-only* key, support contacts).
- Twitch/IGDB, Algolia admin and UPC keys (and, in Phase 2, Tranzila and DONE) exist **only** in Cloud Functions via `defineSecret`. The app never calls those APIs directly.
- Never trust the client for statuses, amounts or who-pays-whom. Offer, deal and listing status changes go through Cloud Functions that validate against Firestore data.
- Money is integer agorot. Use the shared `money` helpers; no floats, no `toFixed` math.
- Webhooks/callbacks: verify authenticity, dedupe by provider ID, log to `events`, then apply via the state machine. Return 2xx quickly.

**Errors**
- Async calls are wrapped; failures map to typed error codes → localized messages in the shared dark-theme `<ErrorState>`/toast. Never show raw provider/Firebase messages to users.
- Functions throw `HttpsError` with a stable `code` and a `details.reason` the client can map.
- Log server errors with context (IDs only, no phone numbers, card data or tokens).

**Style**
- Feature-folder structure (PRD §2.1). Components small and presentational; data access in hooks (`useListing`, `useTransaction`) and `src/lib`.
- Use design tokens from `src/theme`, never raw hex colors in components.
- Prefer the libraries already chosen in PRD §2 over adding new ones.

---

## 6. Useful commands
```
npm install                                   # root, installs all workspaces
npm run typecheck | npm run lint | npm test   # root, all workspaces (lint includes Prettier check)
npm run format                                # Prettier write
npm run web -w @weloot/app                    # quick UI/RTL check in browser (native modules mocked)
npm run build -w @weloot/functions            # esbuild bundle to functions/lib (inlines @weloot/shared)
cd app; npx expo install <pkg>                # add app deps at SDK-compatible versions
npm run emulators                             # build functions + start all emulators (project demo-weloot; needs Java 21)
npm test -w @weloot/rules-tests               # rules tests; starts firestore/storage emulators itself
npx firebase <cmd> -P dev|staging|prod        # real projects; ALWAYS pass -P. Never `firebase use <alias>` (it persists)
gh issue view <n> · gh pr create · gh pr checks
```
App on a phone: README "Running the app on your phone" (EAS dev build + `npm run start -w @weloot/app` + emulators). Use `npx eas-cli@latest <cmd>` from `app/`; EAS builds upload only committed files.

Every Firestore collection or Storage path you open up gets tests in `rules-tests/src/` for each allowed **and** denied path.

Lint with `npm run lint`, never `npx expo lint` — it upgrades ESLint to v10, which `eslint-config-expo` doesn't support yet.
Keep this section accurate as scripts are added (update it in the PR that adds them).

---

## 7. Third-party notes (details in PRD §5)
- **IGDB:** client-credentials token cached server-side; 4 req/s limit; barcodes are *not* in IGDB — use our `barcodes` table + UPC provider fallback.
- **Engagement:** real signals only (PRD §1.2). Never fake listings, users, counts or activity.
- **Phase 2 (do not build yet):** DONE lockers and Tranzila payments. Research and design are in PRD Appendix A.

## Words in the app (owner, 2027-01-02)

Nobody should have to guess a word, least of all a guest. Use these, in both languages:

- **משחקים מבוקשים / wanted games**, never "המבוקשים" or "Wanted" alone in a sentence. The button is **אני רוצה / Want it**.
- **מודעה / listing**, never "עותק" / "copy" or "post". **החלפה / swap**, never "trade" for the act.
- **הספרייה שלי / my library**, with whose it is. **קופסה / case** for the box, never "עטיפה".
- **הסטאש / the stash** is our own word, and it stays (owner: it can catch on). Use it from the first screens on, always beside what it holds (games), so nobody has to guess.
- Hebrew speaks to people in the plural (שלכם, לידכם); only what they say themselves is in the singular.
