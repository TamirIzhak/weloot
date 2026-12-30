# Test plan

How each scenario is checked:

- **Auto**: tests that run on every change (CI).
- **Phone**: the App tour, a real Android system running the app against the dev server.
- **Together**: needs a real phone and people.

A scenario counts as passed only once it ran after the latest change to it. Results of each tour are in its run on GitHub.

## Adding a game (PRD W2)

### When the game shows, and where

| Moment                                             | My listings                        | Search and Home of others              |
| -------------------------------------------------- | ---------------------------------- | -------------------------------------- |
| Before Publish                                     | No. Nothing is saved until Publish | No                                     |
| Publish succeeded ("Your game is listed")          | At once, with the game's cover     | Within about 10 seconds                |
| A photo finished uploading                         | The photo within seconds           | The photo within about 10 seconds more |
| A photo is still uploading, or failed              | The cover                          | The cover                              |
| Every photo removed                                | Back to the cover                  | Back to the cover                      |
| Paused, or reserved in a deal                      | Yes, with its status               | No                                     |
| Removed or closed                                  | Yes, with its status               | No                                     |

### Scenarios

| #   | Scenario                                                             | Expected                                                    | Checked by       |
| --- | -------------------------------------------------------------------- | ----------------------------------------------------------- | ---------------- |
| A1  | Publish without photos                                               | Success screen; the listing shows with its cover            | Auto, Phone      |
| A2  | Publish is off                                                       | The form says what's missing                                | Auto             |
| A3  | Double tap on Publish, or a retry after a lost connection            | One listing                                                 | Auto             |
| A4  | Success → Add photos → two at once → Done                            | Both stay; the listing opens with them                      | Auto, Phone      |
| A5  | Success → See my listing                                             | The new listing opens                                       | Auto             |
| A6  | Success → List another game                                          | An empty search; nothing left of the last game              | Auto             |
| A7  | Later: My listings → Photos → add                                    | The photo joins the others; Done goes back to My listings   | Phone            |
| A8  | Six photos                                                           | Adding is off                                               | Auto             |
| A9  | Remove a photo                                                       | Gone at once, on cards too                                  | Auto, Phone      |
| A10 | Remove the first photo, then add another                             | The new picture shows, not the old one                      | Phone            |
| A11 | Upload fails (no connection)                                         | It says so; retry or drop it; the listing stays             | Auto, Together   |
| A12 | Done during an upload                                                | Waits, then leaves                                          | Auto             |
| A13 | Leave with the phone's back button during an upload                  | The photo still arrives                                     | Together         |
| A14 | Camera, including refusing the permission                            | The photo is added; a refusal says what to do               | Auto, Together   |
| A15 | Android closes the app while the camera is open (little memory)      | The listing stays; the photo has to be taken again (known)  | Together         |
| A16 | Photos on a paused listing                                           | Allowed; only the owner sees them                           | Auto             |
| A17 | Photos on someone else's, a closed or a missing listing              | Refused by the server                                       | Auto             |
| A18 | Very large photo, or one with a location inside                      | Made smaller; the location is gone                          | Auto             |
| A19 | Quick add from an offer                                              | Back to the offer with the new game chosen                  | Auto             |
| A20 | Hebrew: the whole flow                                               | Right to left, nothing cut off                              | Phone, Together  |
