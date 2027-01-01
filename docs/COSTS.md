# What can cost money

The owner wants to be warned **before** anything can cost money (2026-12-30). Keep this list current. Prices were looked up on 2026-12-30; check the linked page before relying on one.

| Service | Free | What costs money | Protection |
| --- | --- | --- | --- |
| Text-message sign-in | Test phone numbers | Every real code. Google's page listed about $0.19 for Israel, possibly out of date | Messages to Israel only; test numbers while testing; dev shutoff |
| Photo storage (me-west1) | Nothing in this region | Stored photos and downloads: very small while testing | Dev shutoff |
| Cloud Functions | 2 million calls a month | More than that; build images | At most 10 copies per function; old images deleted; dev shutoff |
| Server builds (Cloud Build) | 2,500 minutes a month. A server change updates every function but builds only about 2 times, a minute each (measured December 2026: 23 changes, 46 builds, 46 minutes). App-only changes build nothing | $0.006 a minute over that, about 2 cents per server change | Deliveries stop before 2,500; server changes go together; dev shutoff |
| Firestore | 50,000 reads and 20,000 writes a day. Opening Matches reads at most 50 matches and 120 listings, however big the collections | More than that | Dev shutoff; caps on every list |
| Expo builds and updates | 15 Android builds; updates to 1,000 users a month | A paid plan, only if the owner picks one | Build only when native code or app config changes |
| Algolia search | Free Build plan | A paid plan, only if the owner picks one | Stay on Build |
| GitHub Actions | Free for public repos; a monthly allowance for private ones | Minutes over the allowance, only with a payment method and a budget that allows it | GitHub's own spending limit |
| Google Play developer account | - | $25, once | Bought last, by the owner |

Pages: [Firebase](https://firebase.google.com/pricing) · [text messages](https://cloud.google.com/identity-platform/pricing) · [Expo](https://expo.dev/pricing) · [Algolia](https://www.algolia.com/pricing) · [GitHub](https://docs.github.com/billing)

The dev shutoff (about $5 a month) is described in [CLOUD.md](CLOUD.md). It covers the Google rows of the dev project only.

Search goes on below its results with all other listings (#204). That's the same request whatever was searched for, so it adds about one search per visit and none per search; a search that finds nothing uses one less than before. The first "Which game?" screen uses one; a game's own map none.

Opening Wanted asks Algolia once for all its games together (#226), however many there are.

Search opens on what's listed nearby (2027-01-01): one search when the tab is first opened, in place of the one for popular games.

Pulling a list down (#208) asks Algolia again at most once a minute per list, whatever the number of pulls: two searches on Home, one or two in search, one in a "See all" list. Other pulls shuffle what the phone already has.

Home (2027-01-01) makes two searches however far it's scrolled, and reads one document for its boards and one for each of the ten top traders. Those are worked out once a night with the catalog, from at most about 2,050 reads (up to 1,000 finished swaps, 1,000 wanted games and 30 traders), which is well within the free 50,000 a day. The stage's pictures are in the app, so it downloads nothing; they add 0.6 MB once to an update.

Matching reads one document per person instead of every want and listing of both (#315, 2027-01-01): each game someone adds reads about 7 documents for every person who wants it, however big the two collections are. Before, a dealer adding 1,000 games that five people each want read a few million.

## About how much one user costs (estimate, 2027-01-01)

Assumes 12 visits a month with about five searches, 300 Firestore reads and 10 MB of photos each. Real use will differ: check against the first month's bill.

| | Price | One active user a month |
| --- | --- | --- |
| Algolia, above 10,000 searches | $0.50 per 1,000 | $0.03 |
| Photos downloaded | about $0.12 per GB | $0.015 |
| Expo updates, above 1,000 users | $19 a month with 3,000 users, then $0.005 each | $0.005 |
| Firestore and functions | $0.03–0.06 per 100,000 reads | under $0.005 |
| **Together** | | **about $0.05** |

Joining costs once: about $0.19 for the text message, after the first 10 a day.

| Active users | A month, without joining |
| --- | --- |
| 100 | about $0–5 |
| 1,000 | about $45 |
| 10,000 | about $500 |

Firestore's and the message's prices were read on Google's pages; Algolia's and Expo's come from search results of their pages, and the photo price from memory.
