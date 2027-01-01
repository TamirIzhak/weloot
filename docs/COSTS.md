# What can cost money

The owner wants to be warned **before** anything can cost money (2026-12-30). Keep this list current. Prices were looked up on 2026-12-30; check the linked page before relying on one.

| Service | Free | What costs money | Protection |
| --- | --- | --- | --- |
| Text-message sign-in | Test phone numbers | Every real code. Google's page listed about $0.19 for Israel, possibly out of date | Messages to Israel only; test numbers while testing; dev shutoff |
| Photo storage (me-west1) | Nothing in this region | Stored photos and downloads: very small while testing | Dev shutoff |
| Cloud Functions | 2 million calls a month | More than that; build images | At most 10 copies per function; old images deleted; dev shutoff |
| Server builds (Cloud Build) | 2,500 minutes a month. A server change updates every function but builds only about 2 times, a minute each (measured December 2026: 23 changes, 46 builds, 46 minutes). App-only changes build nothing | $0.006 a minute over that, about 2 cents per server change | Deliveries stop before 2,500; server changes go together; dev shutoff |
| Firestore | 50,000 reads and 20,000 writes a day. A Quick Match round can read about 600 when nobody played in the last 5 minutes | More than that | Dev shutoff; nearby listings and wishes are kept for 5 minutes |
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

Matching reads one document per person instead of every want and listing of both (#315, 2027-01-01): each game someone adds reads about 7 documents for every person who wants it, however big the two collections are. Before, a dealer adding 1,000 games that five people each want read a few million.
