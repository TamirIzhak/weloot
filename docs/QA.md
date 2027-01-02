# QA script

Manual checks for the end-of-MVP QA round. Each merged issue adds its steps here. Run every flow in **Hebrew (RTL)** and **English (LTR)**, on the Android dev build against the emulators (README "Running the app on your phone") unless a step says otherwise.

Get sign-in codes from the Auth emulator: `curl http://127.0.0.1:9099/emulator/v1/projects/demo-weloot/verificationCodes`

## Foundation (#4–#7)

- [ ] The app opens to Home without asking to sign in.
- [ ] Profile → language switch: the app restarts and the whole layout mirrors (tab bar, text, icons); switching back works.
- [ ] Tab bar hides when scrolling down a long list and comes back on any scroll up; it stays visible on short screens.

## Sign-in and profile setup (#8, #9)

- [ ] As a guest, tap **+**: the sign-in sheet opens with "Sign in to list your game". Closing it returns to where you were.
- [ ] Phone sign-in: invalid numbers are explained; a valid code signs in; a wrong code is explained and cleared; "Resend" unlocks after 30 s.
- [ ] First sign-in shows profile setup:
  - [ ] Username: "✓ Available" for a free name, "taken" for a used one, an explanation for Hebrew letters, spaces or symbols.
  - [ ] First and last name: letters in any language; digits are explained after leaving the field.
  - [ ] Email: an invalid address is explained after leaving the field.
  - [ ] The promotions box starts unticked; "Continue" stays disabled until the terms box is ticked.
  - [ ] No yellow autofill highlight on Android (needs the build from 2026-10-24 or later).
- [ ] After Continue, the sheet closes and the original action continues.
- [ ] Close the sheet during profile setup: Profile shows "Finish setting up"; its button reopens setup.
- [ ] Profile shows the username; Sign out returns to guest mode.

## Social sign-in (#64)

Needs `docs/OWNER-TODO.md` items 1–3 and a dev build made after them. Until then, development builds show each unset method as "not set up yet".

- [ ] The sign-in sheet opens on the methods: Google, Facebook, Discord, phone. "Phone number" leads to the number; "Other ways to sign in" goes back.
- [ ] **Google:** pick an account → a first sign-in shows profile setup with name and email filled in; the original action continues afterwards.
- [ ] **Facebook:** the Facebook app opens (without it, the browser), approve → back in the app (no "Unmatched route" screen) → profile setup prefilled.
- [ ] **Discord:** the browser opens Discord, approve → back in the app → profile setup prefilled with the Discord name (and email when it's verified on Discord).
- [ ] Backing out of any provider screen leaves the sheet as it was, with no error.
- [ ] The same email already used with another method shows "This email already has an account with another sign-in method".
- [ ] Sign out, then sign in again with the same method: no profile setup the second time.

## One-time phone verification (#65)

- [ ] Sign in with Google (or Facebook/Discord) and finish profile setup. Adding to the want list or an alert works without any phone step.
- [ ] Tap **+** (or Offer / Ask a question once they exist): the sheet asks "Verify your phone"; after the SMS code the original action continues.
- [ ] Do another trading action: no phone step again (also after closing and reopening the app).
- [ ] Verify with a number that already belongs to another account (e.g. a phone-only account): "This number already belongs to another WeLoot account…".
- [ ] Sign in with phone only: trading actions never ask for the phone again.

## Browsing location and saved addresses (#66)

Needs the dev build with the native modules (#63) for location.

- [ ] Profile setup no longer asks for a city.
- [ ] Home and Search show "Choose your area". Tap it → "My location" → allow → the chip shows "Near: <your city>".
- [ ] Deny location permission → a message suggests choosing a city; searching "חיפה" or "haifa" and tapping it sets "Near: Haifa".
- [ ] Close and reopen the app: the chip keeps the place (also as a guest).
- [ ] Signed in: in the location picker, saved addresses appear under "Your addresses"; picking one shows its name on the chip.
- [ ] Add an address (from the picker or later from the Add flow): "My location" fills the street; "Others will see: <area>" appears; the first address is named Home by default.
- [ ] Type an address with its city → "Find this address" → the area preview appears. A made-up address shows "We couldn't find that address".
- [ ] Edit an address (pencil): change its name, save; delete it.
- [ ] Hebrew and English: all texts translated; the chip and lists mirror in RTL.

## Profile tab and Settings (#10)

- [ ] Guest: Profile shows "Join WeLoot" and a Settings button; Settings has language, browsing location, support, legal and version, but no account section.
- [ ] Signed in: Profile shows the username, "Member since <month year>", "No ratings yet" and 0 completed swaps; Wanted, My library and Alerts open.
- [ ] Settings → Language: tap the other language → the app restarts mirrored (RTL ↔ LTR) and stays that way after reopening.
- [ ] Settings → Account shows the sign-in method (Google/Facebook/Discord/phone). A social account shows Phone "Verify" → the verify sheet → afterwards "Verified ✓".
- [ ] Settings → Saved addresses: lists addresses; tap one to edit; "Add an address" works.
- [ ] Settings → Vibration (guests too): switching it on is felt. On: a short vibration when a pull is far enough to refresh, when the lid shuts on a wanted game, on accepting an offer and on the confirmation that completes a swap. Off: none.
- [ ] Search radius chips change the selection and stay after reopening Settings.
- [ ] News and offers switch: on/off sticks after reopening.
- [ ] Support → WhatsApp opens a chat with support with "My user ID: …" filled in (needs `EXPO_PUBLIC_SUPPORT_WHATSAPP`).
- [ ] Terms and Privacy show "Coming soon" until their URLs are set.
- [ ] Sign out returns to the Profile tab as a guest.

## Delete account (#11)

Needs the functions running (emulators) or deployed (OWNER-TODO 6).

- [ ] Settings → Account → Delete account: the screen lists what's deleted; the button stays disabled until the box is ticked.
- [ ] Delete → back on Home as a guest with "Your account was deleted".
- [ ] Sign in again with the same method → a brand-new account (profile setup again); the old username can be taken.
- [ ] In the Emulator UI (Firestore): `users/<old uid>` shows `deleted_user` with `deletedAt`; its `private/settings` and `locations` are gone.
- [ ] With no connection, Delete shows "Couldn't delete your account…" and nothing changes.

## Game catalog sync (#12)

Needs the Twitch credentials (OWNER-TODO 4).

- [ ] Emulator: trigger `catalogSyncNow?mode=full` (README "Game catalog"); it answers with counts (thousands of games) within a few minutes.
- [ ] Emulator UI → Firestore → `games`: e.g. Elden Ring has title, cover image id, platforms (only PS4/PS5/Xbox), genres and similar game ids; no DLC or bundles appear.
- [ ] Run it again without `mode=full`: it finishes fast with few or no writes.
- [ ] Without the credentials, the trigger answers `notConfigured` (503).

## Game search (#13)

Needs Algolia (OWNER-TODO 5) and a catalog sync (#12).

- [ ] Search tab: typing "zelda" shows Zelda games with covers, years and platform chips within about a second.
- [ ] Typos work: "eldn ring" still finds Elden Ring; Hebrew or Japanese alternative names find the game when IGDB has them.
- [ ] Platform chips filter the results (tap again to clear); "Switch" only shows Switch games.
- [ ] A nonsense query shows "No games found".
- [ ] Without the Algolia keys, the tab says game search isn't set up yet.

## Identify a game: barcode and search (#14)

Needs the dev build with the camera (#63), the functions running, a catalog (#12) and Algolia (#13).

- [ ] Tap **+** (signed in, phone verified): "Which game?" with Scan barcode / Search.
- [ ] First time: the camera permission prompt; deny → "Allow camera" and "Search instead"; deny permanently → "Open settings".
- [ ] Scan a game case: "Looking up the barcode…". An unknown barcode → "We don't know this barcode yet" → Search → pick the game → pick the console → Continue.
- [ ] Scan the same barcode again (any account): "Is this your game?" with that game; "Yes" preselects the console.
- [ ] A game on several consoles needs a console choice before Continue; a single-console game is chosen automatically.
- [ ] Search mode alone works without scanning.
- [ ] Leaving the + tab turns the camera off (no camera indicator).

## Location, details and publish (#16)

Needs the functions running and at least one game in the catalog.

- [ ] After choosing the game and console: "Your listing" shows the game, then "Where you swap from" with the first saved address pre-selected (or "Add an address" if none).
- [ ] Publish stays disabled until a condition is chosen and Trade and/or Sale is on.
- [ ] Sale: a price under ₪10 or over ₪1,000 is explained; letters can't be typed.
- [ ] Publish → "Your game is listed!" with the photo nudge; "List another game" returns to a fresh Identify step.
- [ ] Emulator UI → `listings/<id>`: status `active`, game title, cover, condition, the area (rounded lat/lng, area name) and **no** address text or exact coordinates.
- [ ] Double-tapping Publish creates one listing.
- [ ] Delete account (#11) afterwards: the listing's status becomes `removed`.

## Listing photos (#15)

Needs the new dev build (camera, image picker) and the Storage emulator/bucket.

- [ ] After publishing, "Add photos" opens Photos. A listing can stay without photos ("Done").
- [ ] Take a photo and choose several from the gallery: each shows a progress bar, then the photo; at most 6 (buttons disable at 6).
- [ ] "Real photos" badge appears once a photo is stored; removing all photos removes it (Emulator UI: `hasPhotos`, `photoPaths`).
- [ ] Airplane mode during an upload → the tile shows a retry icon; retry after reconnecting works.
- [ ] Download a stored photo from the Storage emulator and check its metadata: no GPS/EXIF, long edge ≤ 1600 px.
- [ ] Refuse gallery permission → a message explains it.

## Listed games in My library (#17)

- [ ] The stash → My library: each listed game has its switch on, with "Listed: Trade or ₪…"; one in a deal says Reserved and has no switch. "Listing" opens its page; that page's "Manage this listing" comes back with it open.
- [ ] The pencil opens the listing's own answers (not the game, console or address) and its photos; Save goes back with "Changes saved" and Undo. Not offered while it's in a deal.
- [ ] The dots: Share (while listed), Swapped (trade listings), Sold (sale listings), Take it down.
- [ ] Switch off → "Only you see it" at once, and the listing is hidden from others (Emulator UI status); on brings it back as it was. Offline: it goes back and says so.
- [ ] Swapped → "Who with?" → "Someone outside WeLoot" → it moves to "Closed listings" at the end, and the game leaves the library.
- [ ] Take it down asks first; then the game is in the library as "Only you see it".

## Adaptive listing grid (#57)

Dev build: Home → "Listing grid preview (dev)" (150 sample tiles; development only). Real feeds use it from #18/#22.

- [ ] Starts at 2 per row. The toggle (list / grid / apps icons) switches 1 ↔ 2 ↔ 3.
- [ ] Pinch out → bigger tiles (fewer per row); pinch in → more per row; one step per pinch.
- [ ] After switching, the list stays near the same games (doesn't jump to the top).
- [ ] 1 per row: full card with condition, area and distance; 2: cover, title, platform, price/Trade, "Real photos"; 3: cover with a color strip and price/Trade.
- [ ] Scrolling at 3 per row stays smooth to the end.
- [ ] Close and reopen the app: the chosen density is kept.
- [ ] Hebrew: columns start from the right; TalkBack reads title, console, condition, price/trade and distance on every density.

## Search tab (#18)

Needs Algolia set up (docs/OWNER-TODO.md 5) and a few published listings (ideally from a second account).

- [ ] With nothing typed: recent searches (tap one to search again, × removes it, Clear empties the list), "Popular near you" games with real counts, and "See all listings near you".
- [ ] Typing shows skeleton tiles, then results in the grid (1/2/3 toggle and pinch work); "Results: N" matches.
- [ ] Your own listings never show; neither do listings of a user you blocked (once blocking exists, #38).
- [ ] Filters: console, trade/sale, condition (several), price from/to (only listings for sale), distance (5–100 km or anywhere). The Filters button shows how many are set; Clear filters resets them.
- [ ] Without a browsing location the distance filter asks you to choose one, and tiles show no distance.
- [ ] Distances on tiles look right from the browsing location; nearer listings come first, with real-photo ones first among similar distances.
- [ ] Switch a listing off in My library → it disappears from search within ~10 s; on → it comes back. Closing (Swapped/Sold) or removing does the same.
- [ ] A new listing shows up in search within ~10 s of publishing; adding photos moves it up.
- [ ] Nothing matches → "No listings match" with Search all of Israel / Clear filters / Choose your location.
- [ ] Scroll a long result list: more results load at the end, with no duplicates.
- [ ] Hebrew: filters, chips and results read right to left; area names show in Hebrew.

## Game page and reporting (#19)

- [ ] Search → tap a result: the game page opens with photos (swipe; "2/3" counter) or the cover, title, console, Real photos badge, Trade/price, condition, case, area with distance, listed date and the owner's notes.
- [ ] Signed out, the page shows everything (nothing hidden for guests).
- [ ] Owner card: username, ★ rating (or "No ratings yet"), completed trades, member since (month and year).
- [ ] Your own listing: a pencil (edit) and dots (opens it in My library) beside the title, and no Report button. Someone else's: a share sign beside the title. Paused listings still open for you, with a Paused badge.
- [ ] Another user pauses or closes a listing while you have it open → "This listing isn't available anymore" → Search for other copies.
- [ ] Report listing as a guest → sign-in sheet ("Sign in to report it"), then the report screen. No phone verification is asked.
- [ ] Report: Send stays disabled until a reason is picked; sending shows "Thanks. We'll look into it." and closes. The report appears in Firestore `reports` (console). Reporting the same listing again updates that report.
- [ ] Hebrew: the page and the report screen read right to left; the username and numbers stay readable.

## Matches, the trade window (#315)

- [ ] Matches: two columns side by side, a game of mine in the middle of one and what it gets in the middle of the other, whose it is and how far. Above and below each, the games before and after it, half its size. A swipe up brings the one below, down the one above, a strong one further, and it always locks on a game; a finger stops it on the way. Another game of mine brings another column. From three games it goes round. A perfect match comes first, with a gold ring around the swap sign. A short tick for each game passed, unless vibration is off.
- [ ] A press on the chosen game opens its page; back returns to the same swap.
- [ ] The grid sign by each side: all its games; from 13, a search and consoles. A press chooses one. Back closes it.
- [ ] Offer: the covers cross over and the ready offer opens; back sends nothing and returns to the same swap. After sending, that person isn't in Matches until the offer is over.
- [ ] With 1 game and with hundreds: nothing jumps, and a strong swipe turns twelve games at most.
- [ ] Nobody wants a game of mine: "No matches right now" and adding games.
- [ ] Inbox: one row above the chats, the same height for 1 match and for 20 and more. One opens its ready offer; more open Matches. The push of a perfect match opens the ready offer too.
- [ ] The ready offer: nothing is sent until the button; then the chat opens. A chat that exists opens at once; a game that's gone leads to the other's page.
- [ ] Stash → Wanted: a game a perfect match has shows my game that gets it, which opens the two in Matches.

## Wanted, the want list (#20)

- [ ] Search results: a sheriff's badge in the corner of each tile; tap → it's stamped gold and stays a badge; at the bottom the gold chest opens on "Added to Wanted", the cover drops in and it shuts with sparks. Tap again → asks before removing.
- [ ] As a guest, the badge opens the sign-in sheet ("Sign in to save your wanted games", no phone step); after signing in the game is added.
- [ ] Both sides confirm a swap → each chat says which game entered the library, and it's there as "Only you see it"; the game each gave is gone from theirs. If it was in Wanted, the library asks once about taking it off.
- [ ] Home's chest → The stash, on Wanted; My library is the tab next to it, and Back leaves the page at once from either.
- [ ] Wanted → Add a game: one console or "Any console"; one that's there says so.
- [ ] Wanted: games newest first with their console (or "Any console"), "N of 500 games"; no switches; "3 copies near you, from ₪80" → those copies (PS4 ones too when PS5 is wanted), "1 copy near you" → its page; without any: "None near you now. We'll tell you when there is." Empty → adding games.
- [ ] The same game on another console is a separate item; adding the same one twice keeps one.
- [ ] Delete account → the want list is gone too (Firestore console: `wantlist/{uid}`).
- [ ] Hebrew: labels and hearts sit correctly in RTL.

## UX round 2 (#204)

- [ ] Search "zelda" → the results, then "More listings to swap" with everything else, similar first; at the end games to search for.
- [ ] Search nonsense → one message, at most three "Did you mean" titles, then the other games.
- [ ] Map: a cover or a gold dot for every game, none on top of another; closer up dots become covers. The chest's lid opens and shuts until the map is there. Tap a game → its card over the map; tap the card → its page; Back → the same map and card. Tap the map → the card goes. Android's Back closes the map, not the app.
- [ ] Game page → Show on map: its cover alone, in its area. Tapping it goes back to its page.
- [ ] Home: two copies of a game on one console are one card with "×2"; it opens both.
- [ ] After a swap both people see "Rate the swap" at the top of the inbox; it goes once rated.
- [ ] + with games in the library: they come first, and a tap opens the form.

## Pull down (#208)

- [ ] Home: pull slowly → the lid opens with the finger; let go early → it shuts and nothing changes. Pull far → the lid stays open for a moment, shuts, and what's listed and the bargains are other games.
- [ ] Pull down and back up without letting go: nothing changes and the page doesn't jump.
- [ ] List a game on another phone, wait a minute, pull → it's the big picture of "New since yesterday".
- [ ] Search → Browse all, pull → other games, still nearest first. Type a name, pull → the results stay, the other games below change.
- [ ] Pull with no internet: the games are shuffled and no error shows.

## Red dots (#210, two phones)

- [ ] First start after the update: no dots.
- [ ] On another tab, get a new perfect match → a dot on Home, then on its card; it goes when the game is opened.
- [ ] A wanted game gets listed nearby → the same.
- [ ] The other person says "We swapped", and the message was read → a dot on Inbox and on the row; both stay after reading it, and go once B answered.
- [ ] Get rated → a dot on Profile, then on the rating; it's gone after leaving the profile, also after restarting the app.

## Matching (#21)

Background only (Home shows matches with #22). Check in the Firestore console (`matches/{uid}/items/{otherUid}`), with two accounts A and B.

- [ ] A wants Elden Ring (PS5); B lists Elden Ring PS5 → within seconds A has a match doc about B (`perfect: false`); B has none.
- [ ] B also wants a game A lists (same console) → both docs say `perfect: true` with both listing IDs.
- [ ] B pauses or closes the listing → A's doc goes (and B's turns one-way or goes).
- [ ] A removes the game from the want list → the docs go.
- [ ] A want list item for "any console" matches a listing on any console; a PS4 want doesn't match a PS5 listing.

## Home feed (#22, #155)

Needs Algolia, and two accounts with listings and want lists for the matches.

- [ ] Guest: the stage runs by itself through its scenes, and a swipe or a dot changes it. Scroll down and back, or open another tab and return: it goes on from where it was. It stays smooth on an old phone.
- [ ] Guest: "Which game have you finished?" → a cover (or a search; a game of several consoles asks which) → it faces another game. Change either one. Swap → sign in → how to list it, open on swapping; Sell → open on the price. The game chosen to get is on Wanted.
- [ ] Signed in: "Hi" and the name. With an offer waiting: who, what for what, and "Answer" opens the chat. After they said "We swapped": "Confirm". With neither, a possible swap. With nothing listed, the question.
- [ ] No game shows twice in the listed parts, and never your own. A cover on the bars or in the fan opens that game's listings.
- [ ] "Most swapped" or "Most wanted": the bars rise when they come into view. "Just released": a swipe or a tap brings a card forward; the star adds it to Wanted, with Undo.
- [ ] "Top traders": three on a podium and up to seven below, with their names and pictures; someone you blocked isn't there.
- [ ] Scroll to the end of "More listings": more keep coming, then "All listings".
- [ ] With 1 game listed in all of WeLoot, and with 1,000: nothing looks broken, and it scrolls smoothly.
- [ ] Receive an offer: it's at the top of Home, and the dot on Inbox stays until you answer.
- [ ] Profile → the picture: pick a character; a photo from the gallery and one from the camera, each cropped. The new picture shows on the profile, a listing, the inbox and a chat on another phone. Back to a character: the photo is gone.
- [ ] Add and remove several games from Wanted on a game's page and back: Home doesn't move or reload. Another tab and back, or a pull: it's up to date.
- [ ] Phone's "Remove animations" on: the stage shows one still picture of each scene, and the bars stand.
- [ ] Hebrew: the big picture is on the right, and the signs at the foot of each read right.

## Smart empty search (#48)

Run the catalog sync once after this deploys (index settings changed: console counts).

- [ ] Search a game nobody listed: "No one has <game> listed yet" with "Add to Wanted" (adds on the chosen console filter, or any).
- [ ] Filter by a console where the game isn't listed but it is on another: "Listed on other consoles: PS4 · 3" → tapping switches the filter and shows them.
- [ ] Similar games that are listed appear as cards (only real listings; none → the row is hidden).
- [ ] With a small radius: "12 results if you widen to 50 km" (or "anywhere in Israel" past 50 km) → tapping widens it. With filters on: "5 results without filters" → clears them.
- [ ] Gibberish search: one message, then all other listings; with nothing listed anywhere, "Try searching for" with games to tap.
- [ ] **+** → Search → "elden ring ps5 disc" finds Elden Ring; gibberish offers "Search all consoles" (console chosen) and games to tap.
- [ ] Every empty search shows at least one action.

## Alerts and New for you (#49) — v0.4.0 (M3 complete)

Pushes need the device registration from #27; until then alerts land on Home only (check `pushed: false` in Firestore).

- [ ] Empty search for a game → "Notify me when it's listed" → "We'll let you know ✓"; as a guest it asks you to sign in first (no phone step). Tap again turns it off.
- [ ] Profile → Alerts lists it with its console and "Within N km" (or "Anywhere in Israel" without a location); Remove works. The note explains that want list games alert too and the push limits.
- [ ] From a second account, list that game nearby → within seconds Home leads with it under "Just listed", with a gold dot (also for want list games within your radius). Tapping opens the game page.
- [ ] Not delivered: your own listings, another console than the alert's, outside the radius, blocked users either way.
- [ ] Pausing and resuming a listing counts as "new" again for people who haven't got it yet; it never shows twice.
- [ ] (After #27) at most one push per alert per 6 hours and 5 a day; the rest only on Home. Push text is in your app language.
- [ ] Delete account → alerts and New for you are gone.

## Conversations, offers and deal model (#23)

Server side only; checked through the screens in #24 (offer composer), #25 (chat) and #47 (deals). In the Firestore console after those: one `conversations/p_{uid}_{uid}` per two people (#326), offers under it with `pending` → `accepted`/`declined`/`withdrawn`/`superseded`/`expired`, and listings `reserved` when an offer is accepted.

## Offer composer and game-page openers (#24)

Two accounts: A owns a listing, B browses it.

- [ ] B (not signed in) on A's game page: "Offer" (primary) and "Ask a question". Each asks to sign in, then for the phone once, then continues.
- [ ] Ask a question → type → Send → the chat opens (placeholder until #25); back on the game page the buttons became "Open chat".
- [ ] Offer: A's game is preselected under "You get"; pick yours under "You give"; "List a game" runs the add flow and comes back with the new game selected.
- [ ] Cash: No cash / I add cash / They add cash, whole ₪1–₪2,000 (₪2,500 shows an error and disables Send). The hint says it's paid in person or by Bit.
- [ ] Cash alone for a trade-only game shows "Cash alone works only for games that are for sale"; for a For Sale game it sends.
- [ ] A game that just went away (paused by its owner) → "One of these games isn't available anymore."
- [ ] Hebrew: both pickers scroll from the right; labels and the amount field read correctly.

## Chat (#25)

Two accounts A (owner) and B, after B made an offer or asked a question.

- [ ] Messages appear live on both phones; mine on the end side in the accent colour, theirs on the start side. Opening the chat clears the unread count.
- [ ] One chat per person (#326): offers about different games land in the same chat, each on its own card, and none replaces another.
- [ ] The strip on top shows every open offer (gold: waits for me, green: a deal); a press scrolls to its card and marks it. "New offer" at its end opens the composer.
- [ ] Offer cards: whose offer, You give / You get with covers, a top-up as "+₪50" under the side that pays it, a sale as money for a game.
- [ ] The recipient sees Accept / Counter / Decline, the sender Withdraw. Decline and Withdraw can be undone for 7 seconds.
- [ ] Counter opens the composer prefilled; sending replaces that offer ("Replaced by a new offer"), and no other.
- [ ] Accept → the same card turns green with "Swapped" (a sale: "Paid and handed over") and "Cancel deal"; the safety tips come once per chat. The games disappear from search.
- [ ] One side confirms → their card says who it waits for, with no buttons; the other side sees who confirmed and is asked. Only after both is it "Swapped", and both can rate.
- [ ] Decline / Withdraw / an offer left 72 h → the right system line, in each phone's language.
- [ ] Hebrew: bubbles and offer cards mirror; the send arrow points left.

## Deals: Swapped, confirm, dispute, cancel (#47)

Two accounts after an accepted offer.

- [ ] Chat header: "Deal agreed: meet and swap" with what each side gives, plus Swapped and Cancel deal.
- [ ] Cancel deal asks for a reason; then both games are back in search ("The deal was cancelled").
- [ ] A taps Swapped → A's game closes at once; B sees "Did you swap … with A?" Yes / No. A sees "Waiting for B to confirm".
- [ ] B taps Yes → "Swap completed!"; B's game closes too; both profiles show one more completed trade.
- [ ] Instead, B taps No → "reported as not happening"; a report appears in Firestore `reports`; no trade counted.
- [ ] My library → ⋯ → Swapped → "Who with?" lists the deal partner first ("your deal"), then people you chatted with about it in the last 30 days, then "Someone outside WeLoot". Choosing a person does the same as Swapped in the chat.
- [ ] Agreed in chat without an accepted offer: My library → ⋯ → Swapped → pick the chat partner → they get "Did you swap…?".
- [ ] After 2 days with the deal still agreed: "Did the swap happen?" in the chat. Waiting for a confirmation: reminders after 1 and 3 days, and after 7 days "wasn't confirmed… doesn't count".

## Inbox (#26)

- [ ] Inbox tab (signed in): groups "Needs action" (offers waiting for your answer, swaps to confirm), "Active deals", "Chats", "Completed"; empty groups are hidden.
- [ ] Each row: the other person's username, the game (also after it's reserved or closed), a line (last message, or what's needed), and an unread count; tap opens the chat and the count clears.
- [ ] The Inbox tab icon shows the total unread (99+ above 99) and updates live; TalkBack reads "Inbox, 3 unread".
- [ ] No conversations → "No conversations yet" with Find games.
- [ ] Hebrew: rows and badges mirror.

## Push notifications (#27): v0.5.0 (M4 complete)

Needs a new dev build only if messaging wasn't in the last one (it is, since #63). Two phones, A and B.

- [ ] After B's first offer or question (or turning on an alert) the system asks to allow notifications; nothing is asked at launch.
- [ ] A gets "New offer from B" / "B asked about <game>" / chat messages ("B: text"); several messages from one chat replace each other.
- [ ] Tapping a push opens that chat (or, for an alert, the game page) from a closed app and from the background.
- [ ] With the app open, a push shows as a toast instead.
- [ ] Accept / decline / withdraw / expiry, "Did you swap…?", completed, cancelled and the deal reminders each reach the right person, in their app language.
- [ ] Settings → Notifications: switching off Messages stops chat pushes but not offers; all kinds start on.
- [ ] Sign out on a phone → it stops getting that account's pushes.

## Ratings (#36)

- [ ] After a completed swap the push says "Tap to rate them"; the chat shows "How was the swap with <name>?" with 5 stars and an optional comment; Send is off until a star is picked.
- [ ] After sending: "Thanks for rating…"; the card doesn't come back. The other trader's profile and owner card show the new average (★ 4.5 (2 ratings)).
- [ ] No rating card for cancelled, unconfirmed or disputed deals.

## Report and block (#37)

- [ ] Chat → ⋯ → Report this person → reasons for a person (scam, offensive, spam, didn't show up, other) → sent; a report doc `reporter_user_<id>` appears.
- [ ] Long-press the other person's message → Report message → reasons for a message → sent. Your own messages can't be reported.
- [ ] Chat → ⋯ → Block → confirmation → "dana is blocked"; the message bar is replaced by "You blocked dana" with Unblock.
- [ ] After blocking, each of you stops seeing the other's listings in Search and Home, and new offers or messages between you are refused. Matches between you disappear.
- [ ] Settings → Blocked users lists them with Unblock; unblocking brings listings back.

## Sharing (#50)

Needs a new dev build (link config changed) and Hosting deployed (`npx firebase deploy --only hosting,functions -P dev`).

- [ ] Game page → Share → the share sheet with "<game> (<console>) is up for grabs on WeLoot: https://…/l/<id>"; your own listing says "I'm offering…". My library → ⋯ → Share too.
- [ ] Want list → Share my want list → "Looking for: …".
- [ ] Open the link on a phone with the app: it goes straight to the game page (after OWNER-TODO §10; before that, the landing page's "Open in WeLoot").
- [ ] Open it in a desktop browser: cover, title, console, condition, "Listed by <username> · <area>", in Hebrew for a Hebrew browser; no notes, phone, address or photos.
- [ ] Pause or close the listing → the link shows "This listing isn't available anymore".

## Rate limits (#38)

- [ ] A brand-new account can start 15 conversations a day (config/limits.newAccountConversationsPerDay); the 16th shows "You're doing that a lot. Take a short break…". Accounts older than 7 days get 30.
- [ ] Sending ~60 messages within 10 minutes, or 40 offers in an hour, hits the same message.

## Deleting an account with open deals (#101)

- [ ] With two accounts, agree a deal, then delete one account: the other person sees the deal as cancelled and their game is listed again.
- [ ] With a pending offer, delete either account: the offer shows as declined and leaves "Needs action" in the Inbox.
- [ ] Sign-up: the terms line mentions a parent's permission for under-18s, in both languages.

## Branding

- [ ] New build: the home-screen icon is the gold chest on red, also with Android's themed icons on.
- [ ] Opening the app: chest on dark, then the chest with "WeLoot"; no color flash between them.
- [ ] Gold buttons, chips, your own chat messages and the "+" have dark text and icons; everything is readable in both languages.
- [ ] Titles show the storybook font in Hebrew and English, with nothing cut off at larger text sizes.

## Installable Android build

- [ ] **Build Android app (cloud)** finishes on Expo, and the app installs and opens on a phone.
- [ ] iPhone, once there is a build: the camera, photo and location permission texts are in the phone's language.

## The stash's lists, and pictures after an installation (2027-01-01)

- [ ] In the stash, swipe slowly between the lists: both move with your finger, side by side, and the gold line goes along. Let go halfway: it turns or goes back smoothly. Going back to a list, it's where you left it.
- [ ] Each list has a search that says how many games it has. "spider man" finds "Marvel's Spider-Man".
- [ ] Install a build over an older one: consoles show a disc or a cartridge, never another sign.

## One sign before the price (2027-01-01)

- [ ] On every card, in Home, search and lists: one sign, always first, then the price. Two cards when it can be swapped (gold with the W for a perfect match), a price tag when it's only for sale. In Hebrew the sign is on the right.

## Search opens on games (2027-01-01)

- [ ] Search shows what's listed near you at once, nearest first, with your last searches in one line above. Typing replaces them; clearing the text brings them back.
- [ ] A card has the picture, the name, the price, and the console with the distance. No condition: that's on the game's page. One listed within the last day says "New".

## Clean pictures on cards (2027-01-01)

- [ ] The development page `/dev/cards` has every kind of card in every size, in both languages. Pictures have no labels: only the Wanted sign at the bottom end and the photos' circles at the bottom start. A perfect match has the gold swap sign beside its price. In a row, the Wanted sign is in the row's top corner and the price under it.
- [ ] Settings, Notifications: offers have the two cards sign, not two arrows.

## Matching (2027-01-01)

Automatic, on every change (`functions/src/matching`, `packages/shared/src/matching.test.ts`, `app/__tests__/swapMatch.test.tsx`, `homeFeed.test.tsx`):

- One side, both sides, and back: a game is added to or taken off Wanted; a listing is added, paused, reserved, sold, deleted, or no longer for a swap.
- Consoles: any, the same one, and an older one's copy that plays on a newer one, never the other way round.
- Several games of one person: only the wanted ones are part of the match.
- Blocking either way.
- Many changes at once, with events late, out of order and twice: the result is compared with the rules written a second time.
- The database fails: each pair is tried three times, and one that fails doesn't stop the others.
- Pushes: once, within the radius, with alerts on, only for a real swap.

On the dev project, after a change to the matching: run the `check-matches` job (docs/CLOUD.md). `missing`, `different`, `leftOver` and `signsWithoutWish` must be 0, or `stillWrong` after a rule changed.

On a phone:

- [ ] Take a game off Wanted, then pull Home: what was found for it is gone, unless an alert found it. Without a pull it stays where it is, on purpose.
- [ ] Someone lists two games and you want one: only that one's page says "perfect match".

## Swap it on, and the console on Home's covers (2027-01-01)

Checked by tests (`swapOn.emulator.test.ts`): once, 21 to 24 days after, 18:00 to 20:00 in Israel, both languages, not for a game that's listed or gone, not with Deals notifications off.

- [ ] Home's covers have the console in a strip above the picture (PlayStation blue, Nintendo red, Xbox green, as in Search, the stash and Wanted), in Hebrew and English; the longest (Series X|S) fits.
- [ ] After a real swap of three weeks: the push comes, and a tap opens "How to list it" for that game; Back leads to the library.

## Placeholders while loading (2027-01-01)

`/dev/loading` shows them all.

- [ ] On a slow connection, open each tab, a game, a chat, the stash and an offer: the shapes of what's coming pulse, and nothing jumps when it arrives. With reduced motion they stand still.
- [ ] Search at 3 per row has the console's strip, as Home's covers do.

## Anyone's page (2027-01-01)

- [ ] Tap the person on a game's page, in a match, at the top of a chat, in a ready offer and among the top traders: their page opens with their picture, rating and games, and Back returns to the same place.
- [ ] As a guest: the page opens, without the menu. Signed in: report and block work from it; a blocked person's games go.
- [ ] Someone without listed games: the page says so. Someone with hundreds: it opens quickly and more come while scrolling.
- [ ] The stash, Wanted: the star has nothing behind it. On covers it keeps its dark ground.

## Home is never empty (2027-01-01)

- [ ] A new user far from every listing still gets a full Home: it's from all of Israel.
- [ ] Without internet, Home says it couldn't load and offers to try again.

## The first look at each screen (2027-01-01)

- [ ] Close the app fully, open it, and go to Search at once: the title is whole from the first moment and the placeholders are easy to see. Again after a few seconds on Home: it's all there at once.
- [ ] The same for Matches, Inbox, the profile, choosing a location, an address and signing in: nothing starts under the status bar or jumps.

## Listings, not games (2027-01-02)

- [ ] Hebrew and English: Home ends with "More listings" and "All listings"; Search counts listings, and so does the button in its filters; a person's page without any says "No listings right now". "Game" is left where it's the game itself: what you finished, want, add or search for.

## The stage: map, chest and hooks (2027-01-02)

As a guest, in Hebrew and English:

- [ ] Every scene has a hook and a line under it, whole also on a narrow phone, and readable while the phone behind comes near. Under the button: free, and joining takes a few seconds.
- [ ] "Next door" (with four listings or more within 25 km): the map's button is pressed, the map comes and closes in, dots become covers, and the closest one is pressed and says how far it is. It stays smooth on an old phone.
- [ ] The stash: the chest slams shut, paper flies out of it and falls, and "Swap it on!" comes out with it.
- [ ] Phone's "Remove animations" on: each scene is one still picture, the map with its games and the chest with its line.
