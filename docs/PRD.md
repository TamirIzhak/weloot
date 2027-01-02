# WeLoot — Product Requirements Document (MVP) · v3

> Source of truth for _what_ to build. For _how_ to work (branching, commits, PRs, checks) see `CLAUDE.md`. For the ordered work list see `docs/BACKLOG.md`.
>
> Anything marked **[OPEN]** is an unresolved business/legal/vendor question. Do not invent an answer: build behind a config value or interface and leave a `TODO(OPEN-x)` that references the question in §14.
>
> **v3 (2026-10-19, issue #46): lean MVP.** Prove that Israeli gamers want a dedicated swap app before adding money handling. No payments, escrow or lockers: users agree a deal in the app and swap in person, and any cash top-up is paid outside the app. Payments and lockers are **Phase 2** (Appendix A).

---

## 1. Product Overview

|                   |                                                                                                                                                                                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Name**          | WeLoot                                                                                                                                                                                                                                      |
| **Market**        | Israel only (ILS, Hebrew + English, Israeli mobile numbers)                                                                                                                                                                                 |
| **Audience**      | Owners of physical console games: PS5, PS4, Nintendo Switch / Switch 2, Xbox Series X, Xbox One                                                                                                                                             |
| **Positioning**   | The first app built only for swapping physical games. Today gamers trade in Facebook/WhatsApp groups and general second-hand apps, where games are mixed with everything else and nothing understands "I have X, I want Y".                 |
| **Core loop**     | List a game in seconds (barcode or search) → get matched (Have/Want) or search → make an offer or ask a question → agree the deal in chat (games + optional cash top-up) → meet and swap → both confirm "Trade completed" → rate each other |
| **Revenue (MVP)** | None. Monetization (fees on in-app payments, locker convenience) comes with Phase 2.                                                                                                                                                        |

### 1.1 Out of scope for the MVP — do NOT build

- **Phase 2 (designed, deferred):** in-app payments, escrow, payouts (Tranzila); smart-locker delivery (DONE); fees. See Appendix A.
- **Not planned:** gamification (levels, XP, achievements, daily rewards), AI condition grading, custom admin/support dashboards, in-app ticketing, digital games/codes, accessories/consoles, multi-currency, a web client (beyond Expo web used for dev previews), map views.

### 1.2 Engagement principle: real signals only

The app should always feel alive and never leave the user at a dead end, **using only real data**:

- ✅ Instant search with skeletons, real alternatives when nothing matches, "notify me" alerts, real demand and supply counts, new-listing alerts.
- ❌ Never fake listings, users, activity, counts or "searching…" states that pretend work is happening. They destroy trust in a marketplace, can break app store rules and Israeli consumer protection law, and gaming communities are small and talk.

### 1.3 Success metrics (Firebase Analytics, §11)

Registration → first listing; listings per user; searches with zero results (and how many become alerts); conversations started per active user (offer vs question); offer → accepted rate; accepted → completed rate; 7-day and 30-day retention; alert → return rate.

### 1.4 Launch strategy (not code, but shapes priorities)

Open to all of Israel from day one (owner decision, 2026-12-30): results show distance, so nothing is limited by region. Focus the first promotion on one area and the most traded consoles (PS5, Switch, Xbox), so the app feels alive there first. Seed real listings with the founding team and gaming-group admins. Every shared listing advertises the app. [OPEN-11]

---

## 2. Decided Tech Stack

These are decisions, not suggestions. Changing one requires the user's approval.

| Concern          | Choice                                                                                                                                                                                                                | Notes                                                                                                       |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| App              | **Expo (React Native) SDK — latest stable**, TypeScript strict                                                                                                                                                        | Uses a **development build** (`expo-dev-client`), not Expo Go, because native Firebase modules are required |
| Routing          | **Expo Router** (file-based, built on React Navigation)                                                                                                                                                               | Custom tab bar for hide-on-scroll (§3.4)                                                                    |
| Styling          | **NativeWind** (Tailwind for RN) + a `theme.ts` token file                                                                                                                                                            | Use logical utilities only (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`) for RTL                           |
| Animation        | `react-native-reanimated`                                                                                                                                                                                             | Tab bar, splash, skeletons                                                                                  |
| Client state     | **Zustand** for UI/session state; **TanStack Query** for request caching; Firestore `onSnapshot` listeners for realtime data (chat, offers, deal status)                                                              | No Redux                                                                                                    |
| Validation       | **zod** at every boundary (forms, Cloud Function inputs, third-party responses)                                                                                                                                       |                                                                                                             |
| i18n             | `i18next` + `react-i18next` + `expo-localization`                                                                                                                                                                     | §3.5 for RTL mechanics                                                                                      |
| Backend          | **Firebase**: Auth, Firestore, Storage, Cloud Functions (2nd gen, Node 22, TypeScript), Cloud Scheduler, FCM, Analytics, Crashlytics, Remote Config                                                                   | Region: **`me-west1` (Tel Aviv)** for Firestore, Storage and Functions in every project (ADR 0001)          |
| Firebase SDK     | `@react-native-firebase/*`                                                                                                                                                                                            |                                                                                                             |
| Sign-in          | Firebase Auth: Google (`@react-native-google-signin/google-signin`), Facebook (`react-native-fbsdk-next`), Discord (browser OAuth via `expo-auth-session`, through a custom token from a Cloud Function), phone (SMS) | W1                                                                                                          |
| Location         | `expo-location` (permission, GPS, on-device geocoding)                                                                                                                                                                | W1 browsing location, W2 saved addresses                                                                    |
| Search           | **Algolia** (game catalog index + listings index), synced from Firestore by Cloud Functions                                                                                                                           | Firestore alone can't do fuzzy search                                                                       |
| Camera / barcode | `expo-camera` (`CameraView` with EAN-13/UPC-A) + `expo-image-picker` + `expo-image-manipulator`                                                                                                                       |                                                                                                             |
| Push             | FCM via `@react-native-firebase/messaging`                                                                                                                                                                            |                                                                                                             |
| Sharing          | React Native `Share` + Firebase Hosting landing pages for shared links (§6 W7)                                                                                                                                        |                                                                                                             |
| Testing          | Jest + React Native Testing Library; Firebase Emulator Suite for rules & functions; `@firebase/rules-unit-testing`                                                                                                    |                                                                                                             |
| CI               | GitHub Actions: install → typecheck → lint → test (app, functions, rules) on every PR                                                                                                                                 |                                                                                                             |
| Envs             | Three Firebase projects: `development-1c64a` (alias `dev`), `staging-d0c10` (`staging`), `weloot-c5fb2` (`prod`); emulators use `demo-weloot`                                                                         |                                                                                                             |

Phase 2 adds Tranzila (payments) and DONE (lockers); see Appendix A.

### 2.1 Repo layout (monorepo, npm workspaces)

```
/app                 Expo app (Expo Router: src/app/(onboarding), (tabs), (deal) …)
  /src/components    Reusable UI
  /src/features/*    Feature modules (auth, listings, search, alerts, conversations, offers, profile, safety)
  /src/i18n          i18next setup + locales/en.json, locales/he.json
  /src/theme         Design tokens
  /src/lib           firebase, analytics, api clients (call Functions only)
/functions           Cloud Functions (TypeScript)
  /src/igdb  /src/algolia  /src/conversations  /src/matching  /src/alerts  /src/notifications  /src/share
/packages/shared     Shared TS types + zod schemas (Firestore models, enums, state machines)
/rules-tests         Security rules tests (emulators)
/firestore.rules  /storage.rules  /firestore.indexes.json
/docs                PRD.md, BACKLOG.md, adr/ (architecture decision records)
```

---

## 3. UI/UX Design System

### 3.1 Tokens (brand "Dragon's hoard", owner-approved 2026-12-30; always reference tokens, never raw hex in components)

| Token                            | Value                                               | Use                                                                 |
| -------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------- |
| `bg`                             | `#180E0E`                                           | App background (dark mode only for MVP)                             |
| `surface`                        | `#231515`                                           | Slots, cards, the tab bar                                           |
| `surfaceRaised`                  | `#33211C`                                           | Pressed and empty parts                                             |
| `border`                         | `#5C3B26`                                           | The 3 px frame of every slot, card, field and choice                |
| `textPrimary`                    | `#FFFFFF`                                           |                                                                     |
| `textSecondary`                  | `#D9CBC3`                                           |                                                                     |
| `primary` = `accent`             | `#F2B840` ("Hoard gold"), dark text `#2A0B0E` on it | The one accent: prices, links, main actions, what's chosen, the `+` |
| `header` / `headerDeep`          | `#7C2431` / `#5A1722`                               | Wine: the top of the stash and of the page to add games             |
| `notice`                         | `#F7DFAE`, dark text `#2A1210` on it                | Cream: messages that something was done                             |
| `success` / `warning` / `danger` | `#22C55E` / `#FB923C` / `#EF4444`                   | Status, errors                                                      |
| Radius                           | cards, buttons and choices 14                       |                                                                     |
| Spacing                          | 4-pt scale                                          |                                                                     |

**Look: the loot inventory** (owner decision, 2026-12-30, from mockups). Listings are item slots in a game's inventory: a frame around the cover, then price, console, condition and distance in words. No colored pills: covers bring the color, gold is the only accent. A Wanted poster (outline / gold) puts a game on Wanted, instead of a heart: in the card's corner, not in line with the price (#242). It fills only on the offer that was tapped, not on other copies of the game (owner, 2026-12-31, #260); the game goes on Wanted either way. A card that stands for several copies (Home) shows the game.

Text contrast must meet WCAG AA (4.5:1) against `bg`/`surface`.

### 3.2 Typography

**Handjet** (pixel letters) for titles, headings, prices, buttons and console names; **IBM Plex Sans Hebrew** for everything else (both Google Fonts, Hebrew + Latin) via `expo-font`. Large headers (36/29/24, Handjet is narrow), body 16, caption 13. The same fonts in both languages so layouts don't jump on language switch.

### 3.3 Layout

Card-based feeds; game slots are framed, rounded and cover-art-first. A card shows the owner's first photo when the listing has photos (with a camera sign, read out as **"Real photos"**), otherwise the IGDB cover (`t_cover_big` / `t_720p`). Also: console name, condition, "Trade" and/or price badge, area and distance (area level, ~1 km). **Icons** (owner, 2026-12-30): our own line icons beside the words for trade, sale, condition, distance and genres; consoles stay in words with a disc or cartridge, never the makers' logos. Every list has a loading skeleton, a helpful empty state (§6 W4) and an error state with retry.

**Wording (owner, 2027-01-02).** WeLoot is a marketplace, not a shop: what it shows, counts and sorts are listings ("מודעות"). "Game" is for the game itself: finished, wanted, added, searched for by name.

**Adaptive listing grid (issue #57).** Listing feeds (search results, and the full lists "All listings", "Bargains", "Has games you want") use one shared `ListingGrid` with a density of **1, 2 or 3 tiles per row, default 2** (Marketplace style: more games per screen).

- **Pinch** out for bigger tiles (fewer columns), pinch in for more tiles: one step per gesture, animated, keeping the scroll position.
- A **visible layout toggle** (1/2/3 icon button) sits at the top of each feed, because pinch alone is hard to discover and not usable by everyone.
- The choice is **remembered per user**: on the device first, synced to the profile once profiles exist.
- **Tile content adapts to density:**

| Density   | Tile shows                                                                                    |
| --------- | --------------------------------------------------------------------------------------------- |
| 1 per row | Cover/photo, title, condition, distance, area, "Real photos", price/"Trade", console          |
| 2 per row | Cover, title (1 line), price or "Trade", console, condition and distance, "Real photos" badge |
| 3 per row | Cover and price/"Trade"; title read by screen readers                                         |

- Columns fill start → end (mirrors in RTL); works with the hide-on-scroll tab bar (§3.4).
- Horizontal Home carousels keep fixed-size cards; the grid applies to vertical feeds.

### 3.4 Bottom tab bar (hide-on-scroll)

Custom tab bar, 5 destinations, with the stash's chest raised in the middle, large and with no frame (owner, 2026-12-31, #268, #270; before, a `+`). Android's Back goes to Home from any tab, and from a page opened from a link or a notification; on Home it says, in the middle of the screen, that going back again leaves (owner, 2027-01-02). A full-width button is for a screen's one main action; what stands beside it is as wide as its words (owner, 2027-01-02). Around it: Home, Search, **Matches** and Inbox; the profile opens from the user's picture in Home's corner (owner, 2026-12-31, #270). The chosen tab has a gold frame and gold sign, never a gold fill. The stash is a page over the tabs with the same bar, and has the `+`. Scrolling **down** past a 10px threshold slides it out (translateY, ~200ms); **any** upward scroll brings it back immediately. Always visible when: content is shorter than the screen, scroll is at top, keyboard is closed after input, or a screen opts out. Implemented with a shared Reanimated scroll value exposed by a `useHideOnScroll()` hook that feed screens attach to their `FlatList`/`ScrollView`. Respect safe-area insets.

### 3.5 Localization & RTL (strict)

- Every user-facing string is an i18n key in `en.json` **and** `he.json`. Keys are namespaced by feature (`offers.cash.label`). A CI check fails if a key is missing from either file.
- Default language = device language if Hebrew, else English. User can change it in Profile Setup and Settings.
- **RN mechanics:** layout direction in React Native is set via `I18nManager.forceRTL()` and **only takes effect after an app reload**. On language change: save preference → `I18nManager.allowRTL(true); I18nManager.forceRTL(isHebrew)` → `Updates.reloadAsync()` (expo-updates). Show a short "Applying language…" state. Enable RTL support in the Expo app config (expo-localization plugin `supportsRTL`).
- Use logical styles only (`marginStart`, `paddingEnd`, NativeWind `ms-/me-`). Directional icons (back arrows, chevrons) flip in RTL; media controls and logos don't.
- Numbers, prices, phone numbers and game titles inside Hebrew text are wrapped so they render LTR correctly (bidi isolation).
- Game titles come from IGDB in English and stay English in both languages.
- Prices formatted with `Intl.NumberFormat(locale, { style: 'currency', currency: 'ILS' })`.

### 3.6 Errors

A shared `<ErrorState>` / toast component. **Messages** (owner, 2026-12-31, #268): one kind, at the bottom. Done: cream, 7 seconds, with Undo. Failed: dark with a gold frame, stays, with Try again (or Got it, when trying again can't help). What the user asked for and can take back is done at once and said, with Undo; what changes something they didn't touch asks first and stays until it's answered; what others see, or can't be taken back, asks before. No explaining texts on pages: if it needs explaining, it's not simple enough. Every async call shows a localized, human message (mapped from typed error codes, never raw API messages) and a retry where it makes sense. A root React error boundary catches render crashes.

---

## 4. Architecture Principles

1. **The client never talks to IGDB, Algolia admin or other third-party APIs with secrets.** Those calls go through Cloud Functions. The client reads Algolia only with a search-only key.
2. **Secrets live in Firebase Secret Manager** (`defineSecret`), never in the app bundle. Anything in the app's `.env` prefixed `EXPO_PUBLIC_` is **public**. A `.env.example` lists every variable with a comment.
3. **The server owns state.** Clients may create listings, messages and offer _requests_; only Cloud Functions change offer status, deal status, listing reservation, ratings aggregates, trade counts and match/alert data. Enforced by Firestore Security Rules + rules tests.
4. **Money is integer agorot** (`amountAgorot: number`, 100 = ₪1), even though the MVP only records agreed amounts. Never floats.
5. **All timestamps are Firestore server timestamps.**
6. **State machines are explicit** (§7) and defined once in `packages/shared`; any transition not in the table is rejected.
7. **Built for Phase 2:** keep deal fulfillment behind a `fulfillmentMethod` field (`'in_person'` in the MVP) so payments and lockers can be added without reshaping data.

---

## 5. External Integrations

### 5.1 IGDB (Twitch) — game catalog

- **Auth:** Twitch `client_credentials` → app access token (~60-day expiry). Cache the token in Firestore `system/igdbToken` (server-only) and refresh on 401 or near expiry.
- **Rate limit:** 4 requests/second; queue requests in the sync job.
- **Catalog sync (scheduled function, nightly + on-demand admin trigger):** pull games for the target platforms, main games only (exclude DLC, bundles, mods; use IGDB's game type field). Platform IDs: PS4 `48`, PS5 `167`, Switch `130`, Switch 2 `508`, Xbox One `49`, Xbox Series X `169`. A console added later is loaded whole on the next nightly run, without reloading the rest. Store `games/{igdbId}` (title, slug, platforms, cover image id, first release date, genres, alternative names, **similar games** for suggestions) and push to the Algolia `games` index.
- **About a game (#128):** the game page shows the **age rating** (PEGI, or ESRB when there's no PEGI rating; as text, since the boards' signs are trademarks) and IGDB's description, in English in both languages. Loaded per game on the first view by the `gameDetails` function and kept in `gameDetails/{igdbId}` for half a year, so the catalog isn't written again.
- **Licensing [OPEN-5]:** IGDB allows commercial use free of charge through its [commercial partnership](https://www.igdb.com/partners), which needs an application (partner@igdb.com) and a visible credit. The credit is in Settings → Legal. Apply before launch.
- **Barcodes:** IGDB does **not** reliably map UPC/EAN barcodes to games. Approach:
  1. Look up `barcodes/{ean}` (our own mapping table).
  2. On miss → call a UPC lookup provider via Cloud Function [OPEN-6] to get a product title → fuzzy-search Algolia `games` → show top results for the user to confirm.
  3. When the user confirms a game for a scanned barcode, write the mapping (`barcodes/{ean}` → `{igdbGameId, platformId, confirmations}`), so the catalog gets better with use. Mappings with ≥2 independent confirmations are auto-trusted.
  4. Always allow falling back to manual search. Free-text titles are **not** allowed.

### 5.2 Algolia

Two indexes, written only by Cloud Functions: `games` (catalog) and `listings` (only `active` listings, with `_geoloc` at area level (~1 km), platform, condition, trade/sale, price, `hasPhotos`). Ranking boosts `hasPhotos` and recency. The app queries with a search-only key.

---

## 6. MVP Workflows & Acceptance Criteria

### W1 — Guest browsing, sign-in on action & trust

_As a visitor, I see everything. I sign in with one tap when I want to save something, and verify my phone once before I trade._

**Guest first (owner decisions, 2026-10-21 and 2026-10-24).** The app opens straight to the tabs; nobody has to sign in to look around.

- **Open to guests, with nothing hidden:** Home, Search, and game pages with everything a listing holds (cover and photos, condition, case, notes, trade/price, area and distance, the owner's username and trust signals), plus sharing. Signing in never reveals more listing information; it only unlocks actions.
- **Needs an account (any sign-in method):** add to the want list, "notify me" alerts, Inbox, and the user's own profile data.
- **Needs a verified phone, once per account:** make an offer, ask a question or send a message, and add a listing (+). Users who signed in with their phone are already verified. Users who signed in with Google, Facebook or Discord verify their phone the first time they do one of these, inside the same sheet, and are never asked again.
- **Sign in at the moment of intent, never a locked page.** A protected action opens a **sign-in sheet** (modal) with a reason tied to the action, e.g. _"Sign in to send your offer"_. When the sheet is done, it closes and **the original action continues** (the offer composer opens, the game is added to the want list, the Add flow starts…).
- **Tab bar is identical for everyone.**
  - **+ (Add)** opens the sheet for guests and for users without a verified phone, then continues to the Add flow. **Inbox** opens the sheet for guests.
  - **Profile** is useful for guests too: a **"Join WeLoot"** card plus language, support and terms; signed-in users get their full profile.

**The sign-in sheet**

- **Language:** the first step has a button with the other language's name. The app restarts to switch, and the sheet opens again (owner, 2026-12-31).
- **Methods:** "Continue with Google", "Continue with Facebook", "Continue with Discord" and "Phone number". The first three are logos in their own colours with the name below, in one row; phone is a wide button (owner, 2026-12-30). No username and password: a verified phone is needed to trade anyway.
  - Google and Facebook are Firebase Auth providers (both through their own SDKs; Facebook's opens the Facebook app when it's installed).
  - Discord isn't a Firebase provider: the app runs Discord OAuth (PKCE) in the browser, and a Cloud Function exchanges the code, reads the Discord profile and returns a Firebase custom token (uid `discord:<id>`).
  - Name and email are taken from the provider when it shares them.
- **Phone:** Firebase Auth SMS (Israeli mobiles only, `+972` prefilled), then the 6-digit code (auto-submit, 30 s resend). WhatsApp OTP is **not** supported by Firebase Auth; it is a post-MVP option via a custom-token flow [OPEN-4].
  - For an account created with Google, Facebook or Discord, the verified number is **linked** to the same account (`linkWithCredential`). A number already linked to another account can't be reused; the user is told to sign in with that phone instead.
  - The server and Security Rules treat a user as verified when their ID token carries a `phone_number` claim.
- **Profile setup** runs inside the sheet right after the first sign-in (#9): username (unique, 3–20 English letters/digits/_, availability shown while typing), first and last name (required, private: shown only to people the user has a conversation with), email (required, private), an **unticked** "Email me news and offers" opt-in (separate consent for promotional messages, stored with its time), and "I'm 16 or older (under 18: with a parent's permission) and agree to the Terms and Privacy Policy" (versioned, timestamp stored). Name and email are prefilled from the provider.
  - **No location at sign-up:** an address is asked for only when posting a game (W2); distances while browsing use the browsing location (below).
  - Language isn't asked again: the app's current language is saved, and Settings changes it.
  - The pending action continues only once the profile is complete. A user who closes the sheet during setup stays signed in; their next protected action (or "Finish setting up" on Profile) reopens the sheet at this step.
- The guest can close the sheet at any time; nothing is lost and they keep browsing.
- AC: guests see every listing detail; actions open the sheet with their reason and continue afterwards; the phone is asked once per account and only for offers, messages and posts; `sign_in_prompted` (with `reason`) on every sheet open; `user_registered` once per new user (with `method`); `phone_verified` once per account.

**Browsing location.** Distances on Home and Search are measured from a browsing location: the device location (with permission, rounded to ~1 km) or a city picked from the CBS locality list, shown as a chip (e.g. "Near: Haifa"). It's kept on the device, works for guests, and signed-in users can also pick one of their saved addresses.

### W2 — Add Game (listing) — fast by default

_As a gamer, I list a game in seconds, and can add real photos to get more offers._

1. **Identify:** search only at launch (owner decision, 2026-12-30). Barcode scanning (§5.1 flow) is built but off; `EXPO_PUBLIC_BARCODE_SCANNING=true` turns it on. Search uses Algolia `games`, filtered by platform. User must pick the exact platform.
2. **Location (saved addresses, like Wolt):** the first post asks for an address: "My location" (device GPS with on-device reverse geocoding) or type an address (on-device geocoding; without location permission, the city in the address), with a label (Home, Work or a custom name). Saved addresses are offered on later posts; new ones can be added at any time and managed in Settings.
   - **Privacy (owner decision, 2026-10-24): an exact address never leaves the owner's private data** (`users/{uid}/locations`). The listing stores only an area-level location: the locality name and code, and coordinates snapped to a ~1 km grid. Others see e.g. "Ramat Gan · ~3 km"; the exact meeting spot is agreed in chat.
3. **Details:** condition (`new_sealed`, `like_new`, `good`, `acceptable`), includes original case (bool), notes (≤300 chars), availability: For Trade and/or For Sale; asking price (required if For Sale, ₪10–₪1,000, informational — paid outside the app). For a trade (#173): up to 5 games the owner would like for it, from their stash or by search (a new one also enters the stash), and whether other offers are welcome too. With no game chosen it's open to offers. The game page and the offer screen show it, and a viewer who has one of the games is told and gets it filled in.
4. **Photos (optional):** up to 6, taken in-app or from the gallery. Client compresses to ≤1600px long edge, JPEG ~0.8, and **strips EXIF/GPS**. Uploaded to `listings/{listingId}/{n}.jpg` in Storage (owner-only writes, images only, ≤5MB). Listings with ≥1 photo get the **"Real photos"** badge and a ranking boost. After publishing without photos, show one nudge: "Add a photo of your disc to get more offers". A small copy (480px, `{n}_s.jpg`) goes up with each photo for the cards. A failed upload says so and can be retried or dropped; Done waits for uploads, and after a new listing it opens that listing.

- **Quick Add:** the whole flow is reusable as a modal that returns the new listing (used from the offer composer, W5).
- AC: can't publish without game + platform + location + condition + at least one of trade/sale; listings never contain the exact address. Publishing takes under ~15 seconds with barcode and no photos. `game_listed` event (with `hasPhotos`). Listing appears in search within ~10s.

### W3 — Want List & Matches

_As a collector, I see people who have what I want and want what I have._

- Users add games to their Want List from search results, a game page, or an empty search (W4) (game + optional platform). Removing a game from Wanted or from the library asks first (owner, 2026-12-30).
- **The stash** (owner, 2026-12-31, #233, from a mock-up): the chest holds two lists, as tabs on one page: **Wanted** (מבוקשים, a sheriff's badge: what the user looks for, i.e. the want list) and **My library** (הספרייה שלי: everything they have). Texts name the list, never "added to the stash". Home's chest opens it on Wanted. A game added to Wanted: its poster is stamped gold, and its cover falls from there into the tab bar's chest, whose lid shuts on it, and then the message comes up (owner, 2026-12-31, #270); on a page without the bar, a chest opens on the message (#242). The `+` opens one page to add games (#268), on the list it was tapped from: a choice of list, search, and one game after another; a second tap takes back. It needs an account, not a verified phone. Removing a game is immediate, with Undo. Each wanted game says how many copies are nearby and from what price, or that we'll tell when there's one. Copies for an older console that play on the one chosen always count (a PS4 copy for PS5); there's no switch for it (owner, #249).
- **Perfect Match** = user B has an _active_ listing for a game on A's want list **and** A has an _active_ listing for a game on B's want list (in a copy that plays on the wanted console: the same one, or the older one it takes, i.e. PS4 on PS5, Switch on Switch 2, Xbox One on Xbox Series X, unless the user asked for that console's version only; see `packages/shared/src/consoles.ts`). **One-way match** = B has something A wants. Computed by Cloud Functions on listing/wantlist writes, stored in `matches/{userId}/items/{otherUserId}` with listing IDs and a score (shorter distance first, then more mutual games and photos). **Owner, 2026-12-30:** only games open to trade make a perfect match (one for sale only is still "has a game you want"); Home's matches keep to the chosen distance; Home, the game page and the offer say which of your games the other person wants ("Wants your Zelda"), and the offer starts with it; when someone's want list creates a new perfect match, the other side gets a push, which counts as an alert (W8 limits and setting, own search radius).
- **Home** (owner, 2027-01-01, from a mock-up): what happens in all of WeLoot, from all of Israel, where Search is for who knows what they look for. Each part makes curious for a reason of its own and has a shape of its own, without rows that move sideways, on a ground that changes between dark, cream and wine; a part without real data isn't there (§1.2).
  - _Up top, a guest_: a stage of four scenes that run by themselves (swap or sell, name your price, right by you, all in your stash), made of real screens of the app and moved in code, not video. Each has a hook, and under it what the app does in plain words (owner, 2027-01-02): this page has to turn a guest into a user. Urgency only from what's true: every listing is one copy. "Right by you" goes from Search's list to its map and closes in on real listings within 25 km, as dots that become covers, on a drawn town (Google's map may not be copied); it's skipped with fewer than four. The chest shuts with a burst and "Swap it on!". It rests when it's out of sight or Home isn't open, and stands still with reduced motion. Below it, one button: "Which game have you finished?" (free, and joining takes seconds) opens the covers; the answer faces a game they could get (each can be changed), with **Swap** and **Sell**, and only those ask to sign in. A game they chose to get goes on Wanted.
  - _Up top, a member_: an offer to answer or a swap to confirm, else the best swap they could make, else (with nothing listed) the same question without the stage.
  - **Just listed** ("New since yesterday" for a member, when all of it is, with gold dots): one big picture and four small; what was found for the member comes first. **Bargains**: a wall of up to nine for up to ₪100, near ones first, with price tags. **Most swapped** (90 days): bars with the covers on them, the first in gold; until three games have three completed swaps each, **most wanted** (by three people or more). **Just released**: a hand of five cards, and a button for Wanted. **More listings**: everything else among the newest 100, then a way to all.
  - Every listing opens its page, and a game with several copies all of them. No search box, location or consoles here: they're in Search. **Top traders** (owner, 2027-01-01; no consent is asked: the name and picture are already public): ten, three of them on a podium, by how many different people they swapped with or sold to in 90 days, equal ones by rating; nobody rated under 4, and only from three people with three such swaps each. Two searches, as before; the boards are worked out once a night (`config/home`) and read as one document.
- **The stash at a glance** (owner, 2027-01-02, from a mock-up): each tab says how many games it has. Above each list, three buttons with a number: all, listed and not listed in My library; all, available and not available in Wanted. A tap shows only those. What's listed or available comes first and is lit up by its blurred cover and a gold frame; what isn't listed has a dimmed cover.
- **Blurred covers** (owner, 2027-01-02): a game's own cover, blurred and darkened, behind it where one or two games are what the screen is about: a game's page without photos, and the two in Matches, wine and gold with a slanted gold line between. In the stash it lights up a wanted game somebody has listed, and the user's own games that are listed. Not in search, chats or forms: it only works while it's rare.
- **Anyone's page** (owner, 2027-01-01): their picture, name, trust signals and every game they have listed, for guests too: all of it is public already. A tap on a person opens it from a game's page, a match, the top of a chat, a ready offer and Home's top traders. A menu reports or blocks them; the games of someone blocked don't show. What they look for isn't there: the want list is private.
- **Vibration** (owner, 2026-12-31, #235): short, and only when a pull is far enough to refresh, a game lands in the chest, a game passes in Matches, an offer is accepted or a swap is completed. Never on ordinary buttons, tabs or scrolling. A switch in Settings turns it off; on Android it also follows the phone's own touch vibration setting.
- Pulling a list down (owner, 2026-12-31, #208) always brings something else: the chest's lid opens with the pull, stays open while it loads and shuts on other games: quick, no shaking. New listings come first, then ones that weren't on screen, shuffled. "Nearest first" stays true (only games equally near are shuffled), and a typed search or a chosen order keeps its results: the other listings below them change. On Home, in search results and in "See all" lists of listings.
- Covers carry the console's name in a strip on top, as on a real game's case (owner, 2026-12-31, #256): words, not makers' logos. The strip is blue for PlayStation, red for Nintendo and green for Xbox, everywhere (owner, 2027-01-01), so gold is only what's ours. The shades are our own; a lawyer looks at it before launch.
- Home stays still after a game is added to Wanted or removed (owner, 2026-12-31, #253): what was found for the user changes only on a pull, or when Home is opened from another tab.
- **Red dots** (owner, 2026-12-31, #210): a number means people wait for the user, a dot means something is new. Each leads step by step to it and goes once it was seen, except an offer or swap that waits: Inbox and its row keep that dot until it's answered (when there's no unread number), so Home doesn't repeat it; Home (a new perfect match, or a game Wanted or an alert found, only when Home really shows it) → its card, until opened; Profile (a new rating) → the rating. An open tab has no dot. None for new listings in general: a dot that's always on gets ignored. What was there before the first time isn't news. None for a game that arrived in the library by itself: the swap's chat, where it happens, says so.
- **Swiping** (owner, 2026-12-31, #272): pages side by side under tabs (Wanted / My library, and the same choice when adding games) also change with a swipe anywhere on the page. The bar's tabs don't: Home's rows and the trade window already move sideways.
- **Matches** (owner, 2027-01-01, #315, from a mock-up), a tab: a trade window. Two columns side by side for one hand: the chosen game in the middle, the one before it above and the one after it below, both about half its size. A swipe moves them along and it locks on a game; from three games it goes round. On one a game of mine someone wants, on the other what they have for it: first games on my want list (a perfect match, a gold ring around the swap sign), then up to three others of each person, the same console first, then the nearest. Only what's near the chosen game is drawn; the grid sign by each side opens all of its games, with a search and consoles from 13 games. A press on a chosen game opens its page, and back returns to the same swap. "Offer" is just the two games, no money; the covers cross over and the ready offer opens, and nothing is sent before it's approved there. Swaps already talked about aren't shown, nor anyone with an open offer between us. With none: a way to add games. What one opening reads is capped: 50 people, 60 listings of each side and one search.
- **Perfect matches in the inbox** (owner, 2027-01-01): one row above the chats, of one height however many there are. One match, there or from its push, opens its ready offer: whose it is, both games (each opens its page), and one button. Nothing is sent before it's pressed; then the chat opens. Several open the trade window.
- A wanted game that a perfect match has shows my game that gets it; a press opens the two in the trade window.
- Quick Match (ten games to answer at a time, #181) was taken out of the app (owner, 2027-01-01). Its two functions are still on the server and nothing calls them.
- **My library:** everything the user has: added by search with its console, or listed. Each game has a switch (owner, #251): on is listed, with what it's offered for; off is seen only by its owner. The first time it asks "How to list it?" (#268): swap, price or both (the last kind is remembered, never the price), condition, original case and a saved address; the whole form is a tap away, and Quick Add in an offer still opens it. Undo takes the listing down and keeps the game. After that it's one tap, which keeps the listing's details and any open offers. A listed game shows once, with its page and what can be done with it (there is no separate "My listings"); only the user sees the others. Taking a listing down keeps the game in the library; a game that was swapped or sold leaves it. A wanted game that's added asks whether to take it off Wanted: yes, keep it, or it was a mistake (which takes it back out of the library); without an answer nothing changes. Closed listings are at the end, folded (#233). A game received in a swap or bought enters by itself once both sides confirmed, seen only by its owner; the chat says so and leads there, and the library asks once whether to take it off Wanted (#240).
- Exclude everywhere: own listings, blocked users, listings not `active`.

### W4 — Search & never a dead end

_As a gamer, I search for a game and always get something useful._

- Search tab: Algolia `listings`; filters on their own screen: several platforms and genres, games on the user's want list, "can be swapped for my game" (people who want one of the user's games and have some to trade; shown only when there are any), only with real photos, trade/buy, condition or better, highest price, distance (area-level geo, from the browsing location). The button there says how many games match (counted in the same search as the results), and set filters show above the results, where a tap takes one off (owner, 2026-12-30). Sorted by nearest (default), newest or cheapest, chosen above the results. **Map** (owner, 2026-12-30): the same results by place on a Google map, at area level (~1 km, never an address); every game has a marker of its own, never grouped (owner, 2027-01-01): a place in its area that comes from the listing's ID, so it's an estimate and says nothing about the address. It's the cover, or a gold dot where there's no room, which becomes a cover closer up. A tap shows the game's card over the map, and a tap on the card opens its page; coming back finds the same card. The map opens on the nearest dozen. The map is a view of the results, not a screen: Back from a game returns to the same place on it, Back again to the list, and only then out of search. **Always something to scroll** (owner, 2026-12-31): below everything a search found, under a line that says they weren't searched for, come all other listings, similar ones first, then nearest, until there are none left; then games to search for. A search that finds nothing says so once, with up to three close titles, and goes on to the same listings. Styled in the app, without a map ID, so it stays free. Every game card shows its city, with the distance when there is one (owner, 2026-12-30). A game page opens its own map too: the area as a circle and where the viewer looks from, never an address. Only this game is on it. Results in the adaptive listing grid (§3.3: 1–3 per row, default 2, pinch or layout toggle).
- Instant results with skeletons while loading; recent searches and popular games when the query is empty.
- Words match from their start; when nothing does, text inside listed titles counts too ("rio" finds Mario). The app names a game only when one fits; otherwise it offers the titles to choose from (owner, 2026-12-30).
- **When nothing matches**, show in order (all real data):
  1. "No one has it yet" plus **"Notify me when it's listed"** (creates a saved search / alert, W8) and **"Add to Wanted"**.
  2. The same game on other platforms, if listed.
  3. Similar games that are listed (IGDB similar games / same genre).
  4. Relaxed filters ("12 results if you widen to 50 km").
  5. **Never an empty screen** (owner, 2026-12-30): "Did you mean" titles, then anything else that is listed, nearest first; with nothing listed at all, well-known games to search for (ideas only, never presented as listed or popular).
- AC: zero-result searches log `search_no_results`; every empty state has at least one action.

### W5 — Conversations & Offers

_As a gamer, I start a deal with a concrete offer, or just ask a question first._

- **Openers on a game page:** primary **"Offer"** and secondary **"Ask a question"**. Once they talked about this game, the chat takes the place of the question; while an offer with this game is open between them, only **"Open chat"** is left.
- **One conversation per two people** (#326), whatever games they talk about. Several offers, and several deals, can be open in it at once; a strip on top shows every open one and leads to its card. A question shows its game by the cover.
- **Free chat:** realtime messages: text, up to 5 photos from the camera or gallery, and one file of any kind up to 10 MB, except files that install or run programs (#167). Only the two participants can open them; they go with the sender's account. System messages for every offer/deal change. A "safety tips" card appears when a deal is agreed (W6).
- **Offer card** (can be sent at any time by either side from the chat's offer button):
  - Games: the listing owner's game(s) on one side, the offerer's game(s) on the other (horizontal picker of their active listings + **Quick Add**, W2).
  - Optional **cash top-up** in either direction (who pays whom, whole ₪, ≤ ₪2,000) and an optional note. For a For Sale listing, a cash-only offer is allowed.
  - Shown in the chat as a card with both sides' covers, the money next to the side that pays it (a sale shows money for a game), the note and **Accept / Counter / Decline** for the recipient (the sender can **Withdraw**).
  - **Counter** opens the composer prefilled; sending it replaces the offer it answers, and no other. The same games offered again replace the earlier offer. Each pending offer is answered by itself; at most 20 wait at once.
  - Offers expire after **72h** without response (config).
  - Cash is **recorded, not processed**; the card says "Paid in person or by Bit".
- **Accepting** turns the offer into a **deal** (W6), shown on the same card. It counts only once both sides confirm, and the card shows who did. All listings in it become `reserved` (hidden from search); other pending offers that include those listings are auto-declined with a system message.
- AC: `conversation_started` (with `opener: offer|question`), `offer_sent`, `offer_countered`, `offer_accepted` events; rules prevent anyone but the two participants from reading or writing the conversation.

### W6 — Deal, meetup & closing the swap

_As an owner, I close my listing the moment I've swapped it. As a trader, a confirmed trade builds my reputation._

Closing a swap has two separate jobs with different rules (owner decision, 2026-10-20):

**1. Listing accuracy: the owner decides alone, immediately.**

- On any own listing (active, paused or reserved) the owner taps **"Swapped"** (or **"Sold"** for a sale) and answers **"Who with?"**:
  - the counterpart of an accepted deal on that listing (suggested first);
  - people they recently chatted with about that listing (last 30 days);
  - **"Someone outside WeLoot"**.
- The listing becomes `traded` / `sold` at once and leaves search and matches. Nothing waits on the other person, so listings never get stuck as reserved.
- "Outside WeLoot" closes the listing without a deal (`closedWith: outside`); it's tracked for analytics (`listing_closed_outside`).

**2. Trust (trade count and ratings): both people must confirm.**

- Choosing a WeLoot user records the owner's confirmation on their deal (it's created if there was no accepted offer yet, e.g. they agreed in chat), and the other person gets a one-tap prompt (push + chat banner): _"Did you swap {game} with {owner}?"_ → **Yes / No**.
- **Yes** → deal `completed`: the trade counts for both (`completedTrades` +1) and both are asked to rate each other (W9). Ratings exist **only** for completed deals.
- **No answer within 7 days** (reminders on day 1 and 3) → deal `unconfirmed`: no trade count, no ratings. Listings are unaffected (already closed by their owners).
- **"No, it didn't happen"** → deal `disputed`, a report is opened for support (W9). Support resolves it to `completed` or `cancelled`.
- Either side may confirm first: in a game-for-game swap each owner closes their own listing, and the second owner's "Swapped" doubles as the other confirmation.

**Around the meetup**

- After an offer is accepted the chat header shows the **deal summary** (games, cash, status) and actions **"Swapped"** and **"Cancel deal"**.
- **Safety tips card** (shown once per deal, both languages): meet in a public place, check the disc/cartridge before swapping, prefer Bit over carrying cash, never pay in advance to someone you haven't met, report anything suspicious.
- **Swap reminder:** 2 days after acceptance, if nobody has closed it, both get _"Did the swap happen?"_ with Swapped / Not yet / Cancel.
- **Swap it on** (owner, 2027-01-01): three weeks after a completed swap, in the evening, each side gets one push about a game they received, if it's still in their library and not listed: _"Finished {game}? Swap it on"_. A tap opens listing it. Once per swap; off with the Deals notifications.
- **Cancel deal** (before anyone confirmed, either side, reason required) → reserved listings back to `active`; repeated cancellations are visible to support.
- AC: a listing closes on its owner's action alone; trade counts and ratings require both confirmations; `listing_closed`, `listing_closed_outside`, `deal_confirmed`, `deal_completed`, `deal_cancelled`, `deal_disputed` events.

### W7 — Share to WhatsApp / Facebook

_As a gamer, I share my listing or want list to my gaming groups._

- Share button on own listings, any game page, and the want list. Uses the native share sheet with localized text + a link `https://<hosting-domain>/l/{listingId}` (Firebase Hosting [OPEN-12]).
- The landing page shows the game cover, title, platform and condition (no personal data beyond username and area) and buttons "Open in WeLoot" / "Get the app" (store links; before store release: a "coming soon" message).
- In the app, opening the link (Android App Links / iOS Universal Links via Expo Router) goes straight to the game page.
- AC: `listing_shared` event; landing pages never expose phone numbers, exact location or photos of a removed listing.

### W8 — Alerts ("Notify me")

_As a collector, the app tells me when a game I want shows up._

- Saved searches from W4 and every want-list item act as alerts. A Cloud Function on new/reactivated listings finds matching alerts (game + platform, within the user's radius) and sends a push: "Zelda TOTK (Switch) was just listed in Ramat Gan".
- Rate limits: max 1 push per alert per 6 hours, max 5 alert pushes per user per day; the rest go to an in-app "New for you" list.
- Users manage alerts in Profile → Alerts.
- AC: `alert_created`, `alert_notified`, `alert_opened` events.

### W9 — Ratings, Reporting & Safety (required for App Store/Play approval of user-generated content)

- After a completed deal each party rates the other (1–5 + optional comment). `users.ratingAvg` / `ratingCount` / `completedTrades` updated by a function. Profiles show these plus account age as **trust signals**.
- **Profile picture** (owner, 2026-12-31, #232): 24 ready-made characters, our own drawings; everyone has one from the start and changes it with one tap. Or their own photo from the camera or the gallery, cropped to a circle, without location data. Shown beside the name on the profile, listings, the inbox, chats and the block list. A photo is public: people report it by reporting the user, and deleting its file in Storage (`avatars/{uid}/`) brings the character back. It goes with the account. No automatic check of photos yet: it could cost money, so ask the owner first.
- **Report** a user, listing or message (reason + details); **block** a user (blocked users can't see each other's listings or message each other). Reports land in `reports` for manual review in the console; support contact via WhatsApp/email link.
- Delete account (Settings): required by both stores. Deletes/anonymizes personal data, cancels open offers and deals.

---

## 7. State Machines (implement in `packages/shared`, enforce in Functions)

**Listing** (owner-controlled closing, W6):

```
draft ──publish──▶ active ⇄ paused                    (pause / resume, owner)
active ──reserve──▶ reserved                           (an offer including it is accepted, system)
reserved ──release──▶ active                           (that deal is cancelled, system)
active | paused | reserved ──closeTraded──▶ traded     (owner taps "Swapped")
active | paused | reserved ──closeSold────▶ sold       (owner taps "Sold")
draft | active | paused ──remove──▶ removed            (owner)
```

`traded`, `sold` and `removed` are final; to offer the game again the owner lists it anew.

**Offer** (any number per conversation):

```
pending ──accept────▶ accepted     (creates the deal)
pending ──decline───▶ declined
pending ──counter───▶ superseded   (the offer that answers it is pending)
pending ──withdraw──▶ withdrawn    (by sender)
pending ──72h───────▶ expired
pending ──listing reserved elsewhere / removed──▶ declined (system)
```

**Deal** (one per accepted offer; `fulfillmentMethod: 'in_person'`). Its status only affects trust (trade counts, ratings); listings are closed by their owners (W6).

```
agreed ──first confirm──▶ awaiting_confirmation ──second confirm──▶ completed
   (a deal created by an owner's "Swapped" without an accepted offer starts in awaiting_confirmation)
agreed ──cancel (reason)──▶ cancelled
awaiting_confirmation ──7 days without the second confirm──▶ unconfirmed
awaiting_confirmation ──"it didn't happen" (the side asked to confirm)──▶ disputed
disputed ──ops resolves──▶ completed | cancelled
```

Each participant confirms at most once. Only `completed` deals increment `completedTrades` and allow ratings.

---

## 8. Data Model (Firestore)

All docs have `createdAt`, `updatedAt` (server timestamps). `🔒` = server-write only.

| Collection                                     | Key fields                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users/{uid}`                                  | **Public profile**, readable by everyone incl. guests: `username`, `usernameLower`, `ratingAvg🔒`, `ratingCount🔒`, `completedTrades🔒`, `createdAt`, `updatedAt`, `deletedAt🔒`. The phone number is **not** stored in Firestore; it stays in Firebase Auth.                                                                                                                                                                                                                                                                                       |
| `users/{uid}/private/settings`                 | **Owner only:** `firstName`, `lastName`, `email` (lower-case), `marketingOptIn`, `marketingOptInAt?`, `preferredLanguage ('he'\|'en')`, `tosVersion`, `tosAcceptedAt`, `ageConfirmed`, `fcmTokens[]`, `blockedUserIds[]`, `searchRadiusKm` (default 25). Other users never read this doc: conversations get the participants' names from a Cloud Function.                                                                                                                                                                                          |
| `users/{uid}/locations/{id}`                   | **Owner only:** saved addresses for posting: `label`, `address`, `lat`, `lng` (exact), `cityId` (CBS code, when known), `areaName`. Never copied to public docs as-is                                                                                                                                                                                                                                                                                                                                                                               |
| `usernames/{usernameLower}`                    | `uid` (uniqueness guard). Written in the same atomic batch as the profile and settings; Security Rules check the three together                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `games/{igdbId}` 🔒                            | `title`, `slug`, `platformIds[]`, `coverImageId`, `releaseDate`, `genres[]`, `altNames[]`, `similarGameIds[]`                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `barcodes/{ean}` 🔒                            | `igdbGameId`, `platformId`, `confirmations`, `trusted`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `listings/{id}`                                | `userId`, `igdbGameId`, `platformId`, denormalized `gameTitle`, `coverImageId`, `condition`, `hasCase`, `notes`, `isForTrade`, `isForSale`, `askingPriceAgorot`, `swapFor🔒[] {igdbGameId, platform?, gameTitle}`, `openToOffers`, `photoPaths[]`, `hasPhotos🔒`, `status🔒` (after create), `location🔒 {areaName, cityId?, lat, lng, geohash}` (area-level: snapped to a ~1 km grid from the chosen saved address; set by the publish function), `closedWith🔒?` (`{kind: 'deal', userId, conversationId}` or `{kind: 'outside'}`), `closedAt🔒?` |
| `wantlist/{uid}/items/{igdbGameId_platformId}` | `igdbGameId`, `platformId`, `gameTitle`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `library/{uid}/games/{igdbGameId_platform}`    | `igdbGameId`, `platform`, `gameTitle`, `coverImageId?`, `createdAt`. Owner only (#181)                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `quickMatch/{uid}`                             | `platforms` (consoles the user has), `hidden` (games that are "not for me"). Owner only (#181)                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `alerts/{uid}/items/{id}`                      | `igdbGameId`, `platformId?`, `query?`, `radiusKm`, `source ('search'\|'wantlist')`, `lastNotifiedAt🔒`                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `matches/{uid}/items/{otherUid}` 🔒            | `theirListingIds[]`, `myListingIds[]`, `perfect`, `swap` (they want a game of mine that's open to trade; then there's a match even when they have nothing I want), `score`, `distanceKm`                                                                                                                                                                                                                                                                                                                                                            |
| `matchLists/{uid}` 🔒                          | `wants`, `listings`: one person's wants and active listings in one document, so matching doesn't read a big collection each time. Functions only                                                                                                                                                                                                                                                                                                                                                                                                    |
| `conversations/p_{uid}_{uid}`                  | One per two people (#326). `participants[2]`, `openedWith ('offer'\|'question')`, `lastMessageAt🔒`, `lastMessagePreview🔒`, `unread {uid: n}🔒`, `about[]🔒` (the last 50 listings they talked about), `game?🔒` (the latest of them, with its cover), `open🔒 {offerId: {fromUid, toUid, state ('pending'\|'agreed'\|'awaiting_confirmation'\|'completed'), waitsFor[], itemsFrom[], itemsTo[], items, cashAgorot, cashPayerId?, at}}` (what isn't over, for the inbox and the strip)                                                             |
| `conversations/{id}/messages/{id}`             | `senderId` (`'system'` for system messages), `type ('text'\|'offer'\|'system'\|'safety_tips')`, `text?`, `photoPaths[]?`, `file? {path, name, size}`, `offerId?`, `game?` (what a question is about), `createdAt`                                                                                                                                                                                                                                                                                                                                   |
| `conversations/{id}/offers/{id}`               | `fromUid`, `toUid`, `itemsFrom[]`, `itemsTo[]` (listing IDs), `cashAgorot`, `cashPayerId?`, `note?`, `status🔒`, `supersedesOfferId?`, `expiresAt🔒`, `deal?🔒 {status, confirmedBy[], awaitingSince?, fulfillmentMethod: 'in_person', agreedAt, completedAt?, cancelReason?, ratedBy[]?}` (clients create via callable function only)                                                                                                                                                                                                              |
| `ratings/{offerId_raterId}`                    | `raterId`, `rateeId`, `stars`, `comment`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `reports/{id}`                                 | `reporterId`, `targetType ('user'\|'listing'\|'message'\|'deal')`, `targetId`, `reason`, `details`                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `feedback/{id}`                                | `kind ('bug'\|'idea'\|'question')`, `text`, `contact?`, `userId?` (none for guests), `photoPaths[]?`, `app {version, update?, os, device?, language}`, `status ('new')`, `createdAt`. Server-only                                                                                                                                                                                                                                                                                                                                                   |
| `config/{doc}`                                 | admin-edited public settings (`config/app`: min app version, launch regions; `config/limits`: offer expiry, alert limits)                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `system/*` 🔒                                  | provider tokens; denied to all clients                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

Composite indexes live in `firestore.indexes.json`. Security rules are tested for every collection: **guests (unauthenticated) may read `games` and `active` listings** (W1, browsing); users read public profile fields of others and write only their own permitted fields; conversations, messages and offers are readable only by the two participants; blocked users can't open conversations with each other; all 🔒 fields and collections are client-write denied.

---

## 9. Screen Inventory

**A. Start & sign-in:** `Splash` (logo animation while auth state loads) → straight to the tabs. **Sign-in sheet** (modal, opened by protected actions, W1): `Methods` (Google, Facebook, Discord, phone) → for phone: `Phone` (+972, validation) → `Verify` (6-digit code, resend timer 30s) → `ProfileSetup` on first sign-in (username, name, email, opt-in, TOS) → closes and continues the action. Offers, messages and posts by a user without a verified phone open the sheet at `Phone` → `Verify` (links the number to the account).

**B. Tabs (custom hide-on-scroll bar):**

1. `Home`: what happens in WeLoot: just listed, bargains, most swapped or wanted, just released.
2. `Search`: query + filters, list view, smart empty states (W4).
3. `The stash` (center chest, sign-in required; guests get the sign-in sheet): Wanted and My library; its `+` opens `Add games`; a game's switch opens `How to list it?` → `Details` (optional) → `Photos` (optional).
4. `Inbox` (sign-in required; guests get the sign-in sheet): conversations grouped as Needs action (offers to answer, confirmations) / Active deals / Chats, a row per person; unread badges.
5. `Matches` (sign-in required; guests get the sign-in sheet): the trade window. `Profile` opens from Home: the stash (Wanted, My library), Alerts, ratings and trade count, Settings. Guests see a "Join WeLoot" card plus language, support and terms.

**C. Deal stack:** `GameDetail` (cover/photos, owner card with trust signals, Offer / Ask a question / Open chat, Share, Report), `OfferComposer` (with Quick Add modal), `Conversation` (open offers strip + chat with offer cards), `RateUser`, `Report`.

**D. Settings:** Account (username, sign-in methods, phone (verify), saved addresses, delete account) · Preferences (language, browsing location, search radius: a bar to drag between stops from 5 to 100 km) · Notifications (offers, messages, alerts, deal reminders) · Safety (tips, blocked users) · Support (WhatsApp deep link `https://wa.me/<EXPO_PUBLIC_SUPPORT_WHATSAPP>?text=` prefilled with user ID; email fallback via `mailto:`) · Legal (TOS, Privacy: remote URLs, both languages) · App version. **Report a bug or contact us** (owner, 2026-12-30), for guests too: a bug, an idea or a question, up to 3 screenshots (signed in), and an email or phone for an answer. The team reads it in the Firebase console; it goes with the account.

---

## 10. Notifications (FCM)

Push + in-app badge for: new conversation (offer or question), new message (collapsed per conversation), counter-offer, offer accepted/declined/expired, deal confirmation requested, deal reminders, rating request, alert matches (rate-limited, W8). Text localized server-side using the recipient's `preferredLanguage`.

The system permission is asked where a push obviously helps, never at launch: after publishing a game, with the first game on the want list, after an offer or a question, and when turning on an alert (owner decision, 2026-12-30).

---

## 11. Analytics, Admin, Support

- **Analytics** (`@react-native-firebase/analytics`), events: `sign_in_prompted` (reason), `user_registered`, `game_listed`, `photo_added`, `wantlist_added`, `search_performed`, `search_no_results`, `alert_created`, `alert_notified`, `alert_opened`, `conversation_started`, `offer_sent`, `offer_countered`, `offer_accepted`, `deal_completed`, `deal_cancelled`, `deal_disputed`, `listing_shared`, `listing_closed`, `listing_closed_outside`, `deal_confirmed`, `report_submitted`. No PII in event params (IDs only).
- **Crash reporting:** Firebase Crashlytics.
- **Admin:** Firebase console / Rowy only. No admin screens. Ops tasks (review reports, resolve disputed deals, edit `config/*`, ban users) are done there.
- **Support:** WhatsApp/email deep link only.

---

## 12. Non-Functional Requirements

- **Performance:** cold start < 3s on a mid-range Android; search results < 300ms; feed images via `expo-image` with caching; lists virtualized.
- **Privacy (Israeli Privacy Protection Law incl. Amendment 13):** data minimization, exact addresses only in the owner's private data and area-level location (~1 km) everywhere else, EXIF stripped, privacy policy in Hebrew, account deletion. Users' phone numbers are never shown to other users; people may share contact details in chat themselves.
- **Accessibility:** labels on all touchables, dynamic type up to 1.3×, contrast AA, RTL screen reader order.
- **Security & abuse:** App Check (Play Integrity / App Attest) on Functions and Firestore; rate-limit callable functions (offers, conversations, barcode lookups, reports) per user; new accounts limited to 15 new conversations per day (config; 5 until offering a swap became one tap, owner, 2026-12-31).
- **Platforms:** iOS 15+ and Android 8+ (verify against the chosen Expo SDK's minimums).

---

## 13. Environments & Configuration

- `.env.example` (app, public only): `EXPO_PUBLIC_FIREBASE_*`, `EXPO_PUBLIC_ALGOLIA_APP_ID`, `EXPO_PUBLIC_ALGOLIA_SEARCH_KEY`, `EXPO_PUBLIC_SUPPORT_WHATSAPP`, `EXPO_PUBLIC_SUPPORT_EMAIL`, `EXPO_PUBLIC_ENV`, `EXPO_PUBLIC_USE_EMULATORS` (dev only).
- Functions secrets (Secret Manager), MVP: `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`, `ALGOLIA_ADMIN_KEY`, `UPC_LOOKUP_API_KEY`. Phase 2: Tranzila and DONE credentials (already declared in `functions/src/secrets.ts`, unbound).
- EAS Build profiles: `development`, `preview` (staging), `production`, one app ID and Firebase project each (README).

---

## 14. Open Questions (owner: product/business — the agent must not decide these)

| ID      | Question                                                                                                    | Default until answered                                                                                                                                                                                               |
| ------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OPEN-4  | Is WhatsApp OTP a must-have for launch, or is SMS OK?                                                       | SMS via Firebase                                                                                                                                                                                                     |
| OPEN-5  | IGDB commercial-use agreement signed?                                                                       | Apply for IGDB's free partnership before launch; credit shown in the app                                                                                                                                             |
| OPEN-6  | Which UPC/EAN lookup provider (cost, Israeli barcode coverage)?                                             | Not needed for launch: scanning is off, search by name (owner, 2026-12-30)                                                                                                                                           |
| OPEN-8  | Policy for fraud in in-person deals (fake/damaged games, no-shows, repeated cancellations): warnings, bans? | Manual review of reports; no automatic bans                                                                                                                                                                          |
| OPEN-9  | Minimum age / ID requirements?                                                                              | 16+; under 18 with a parent's permission (owner, 2026-12-30). Revisit for payments (Phase 2): 18+                                                                                                                    |
| OPEN-10 | Branding assets (logo, final colors, app icon, splash)?                                                     | Done (owner, 2026-12-30): battered gold chest with a W lock, on dark brown `#2E1A14` in the app icon (the lock stays dragon red `#7E1622`); sources in `app/assets/brand`. Trademark check still to do before launch |
| OPEN-11 | Launch region(s) and consoles to focus on? Seeding plan (who lists first)?                                  | All of Israel (owner, 2026-12-30); who lists first is still open; all six platforms supported (Switch 2 is its own console), PS5, Switch and Xbox featured (owner, 2026-12-30)                                       |
| OPEN-12 | Domain for shared links (`weloot.co.il`?) and store listing timing?                                         | Firebase Hosting default domain for QA and alpha (owner, 2026-12-30); own domain decided before launch                                                                                                               |

Phase 2 questions (payments, fees, invoicing, DONE details) are in Appendix A.

---

## Appendix A — Phase 2: in-app payments and smart lockers (deferred)

Kept so Phase 2 can start from the research already done. **Do not build in the MVP.** GitHub issues #28–#35 hold the work, in the "P2" milestones.

### A.1 Goals

Let users pay a cash top-up or buy a game inside the app with protection (funds held until the buyer has the game), and swap without meeting via DONE smart lockers. Revenue: a platform fee on in-app payments and a locker convenience fee.

### A.2 DONE Smart Lockers (Locker2Locker API)

Documented in `Done-l2l-API-24042024.docx`. Swagger: `https://l2l-api-test.cleanbox.co.il/swagger/index.html` (test). The Word doc is incomplete; read the Swagger first.

- **Auth:** `POST /api/Login` `{ userName, password }` → `{ token, result }`; JWT ≈ 24h, cache server-side.
- **Endpoints:** `GET /api/Station` (cache; show `isAlive && isAvailableToEveryOne && emptyLockers > 0`), `POST /api/Station/location?lat=&lng=` (nearest, `distance` unit unconfirmed), `POST /api/Order` (one leg: `externalOrderNumber`, `toStationNumber`, from/to names and 10-digit Israeli mobiles; HTTP 200 with `status:false` is a failure), `POST /api/Order/return/{externalOrderNumber}`.
- **Status codes:** 3 New (awaiting drop-off), 0 in source locker, 1 picked by driver, 4 in target locker, 5 collected by receiver, 6 cancelled (New orders auto-cancel after 7 days).
- **Unknowns:** webhook vs polling, drop-off/pick-up code delivery, sender station selection, `externalOrderNumber` limits, production pricing. Design: `DoneStatusSource` interface (webhook + poller) feeding one idempotent `applyLegStatus`.
- One order per direction: a trade has two legs, a sale one. Drop-off deadline 72h; inspection window 24h after collection; failure paths (no-show, one-sided drop-off, problem report) refund or return.

### A.3 Payments — Tranzila

- Tranzila is a card gateway; it doesn't hold funds or pay out to sellers. Holding buyers' money for sellers **may require a license** under Israeli payment-services regulation: legal review first.
- Hosted payment page in a WebView; card data never touches WeLoot. Only the server-to-server notify callback (verified, idempotent) marks a payment paid.
- `PaymentProvider` interface: `capture_then_payout` (capture at acceptance, hold in a ledger, manual/batch payouts, refunds via API) or `preauth` (J5; likely too short for locker round trips).
- Saved cards via Tranzila tokens only; seller bank details server-only.
- Data (Phase 2): `payments`, `payouts`, `payoutAccounts`, `lockerLegs`, `lockerStations`, `events`; deal gains `fulfillmentMethod: 'locker'` and an escrow status (`none | pending | held | released | refunded | disputed`).

### A.4 Phase 2 open questions

| ID     | Question                                                                                                                                                                                          |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OPEN-1 | Platform fee % (on in-app payments) and locker fee per leg (₪)? Who pays the locker fee? DONE's per-shipment cost?                                                                                |
| OPEN-2 | Legal structure for holding buyer funds (license, a licensed payment facilitator/marketplace provider, or capture-and-manual-payout)? Tranzila terminal type, J5 availability, refund API access. |
| OPEN-3 | Who issues receipts/tax invoices for WeLoot fees (VAT 18%)? Invoicing provider?                                                                                                                   |
| OPEN-7 | DONE: webhook or status polling? Sender drop-off station selectable? How users get drop-off/pick-up codes? `externalOrderNumber` limits? Production credentials and pricing?                      |
