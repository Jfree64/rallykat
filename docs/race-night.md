# Race night

`/race-night` runs a race from a phone: register riders, draw the bracket, time each heat, and publish results as they happen. It's for organizers only.

## Set up (once)

Do these before the first real race. Until then you can still use a practice night, once step 3 is done.

1. **Deploy the Studio schema.** Adds the `raceNight` type and optional heat times.

   ```sh
   cd cms && npm install && npm run deploy
   ```

2. **Create a Sanity token.** In [sanity.io/manage](https://www.sanity.io/manage), open the project, then **API → Tokens → Add API token**. Name it `race-night` and pick **Editor**. Viewer can't write, and Editor is the lowest built-in role that can. If your plan has custom roles, use one that can read everything and create and update only `event`, `player` and `raceNight` documents.

3. **Add two variables in Netlify**, under **Site configuration → Environment variables**. Mark both as secret, and make sure their scope includes **Functions**.

   | Variable                 | Value                                                                     |
   | ------------------------ | ------------------------------------------------------------------------- |
   | `SANITY_API_WRITE_TOKEN` | The token from step 2                                                     |
   | `ORGANIZER_EMAILS`       | Emails allowed in, separated by commas. They must match a RallyKat account |

   Never add a `NEXT_PUBLIC_` prefix to these: that would send them to every visitor.

4. **Redeploy the site.** Then sign in, open `/race-night`, and run a practice night from start to finish.

5. **Install it.** In Safari use **Share → Add to Home Screen**; in Chrome use **Add to Home screen**. Open it once with a signal, so it can start without one later.

Supabase needs no migration. The organizer signs in with a normal account and a confirmed email.

## Run a night

1. **Pick the event.** It has to be published in Sanity, and in a series if its points count for a season. If it already has heats that weren't entered here, the app asks before replacing them.
2. **Register.** Search and tap. For someone new, type their name and tap **New rider**. The bar at the bottom shows the bracket that count gives.
3. **Draw.** Shuffle, or tap two riders to swap them. The bracket is public from the moment you tap **Start racing**. You can go back to add a late rider until the first heat has been run.
4. **Race.** Tap **Start**, then tap a rider's button each time they pass. The heat ends by itself after the last lap. Check who won and confirm.
5. **Finish.** Open **Points**, check the list, then tap **Add to season totals**.

When things go wrong:

| What happened                     | What to do                                                                                     |
| --------------------------------- | ---------------------------------------------------------------------------------------------- |
| Tapped the wrong rider            | **Undo**                                                                                       |
| Missed a tap                      | **DNF / end → End now**, then pick the winner                                                   |
| Didn't finish                     | **DNF / end**, then the rider                                                                  |
| Too close to call                 | Within 0.15 s the app won't guess. Pick the winner, or **Run it again**                          |
| Rider left                        | **Rider dropped out**, then bring someone back or call a walkover                              |
| Wrong winner, noticed later       | **Bracket**, the heat, **Change the result**. It lists any later heats that need running again |
| No signal                         | Keep racing. The bar shows how many results are waiting, and they go up by themselves          |
| Phone died                        | Open the same event on another phone and take over from the last saved result                  |
| "Not saving: needs you"           | Another phone, or someone in the Studio, changed the results. Tap it and pick which to keep     |

Don't edit an event's heats in the Studio during a race, and don't publish an old draft of it afterwards: that would overwrite the results.

## Bracket rules

| Riders   | Heats per round | Final    |
| -------- | --------------- | -------- |
| 4        | 2, 1            | Two-up   |
| 5 to 6   | 3, 1            | Three-up |
| 7 to 8   | 4, 2, 1         | Two-up   |
| 9 to 12  | 6, 3, 1         | Three-up |
| 13 to 16 | 8, 4, 2, 1      | Two-up   |
| 17 to 24 | 12, 6, 3, 1     | Three-up |

- Round 1 is 2 laps, with one more each round. The final is always 4. You can change a heat's laps before it starts.
- Spare places in round 1 go to **redemption**: riders who are already out. With an odd count, the last rider drawn races a redemption rider. Full heats run first, so there are riders to pick from.
- The organizer picks who comes back. The suggestion is whoever has been redeemed least, then had the fastest laps, then has rested longest.
- A redeemed rider who wins advances like anyone else, and can be redeemed again after losing again.
- If nobody finishes a heat, its place in the next round goes to redemption.

## Points

| Result           | Points                     |
| ---------------- | -------------------------- |
| Out in round 1   | 1                          |
| Out in round 2   | 2                          |
| Out in round 3   | 3                          |
| 3rd in the final | 5 (provisional)            |
| 2nd in the final | 6 (provisional)            |
| 1st in the final | 7 (provisional)            |

- Points are set by a rider's **first loss of the night**. Redemption never adds any, even for winning the final. The riders behind them still score the place they finished in.
- A first-time rider in a redemption heat hasn't been eliminated, so they score as usual.
- Dropping out scores the round they left in. Leaving before the final scores last place in it. Someone who never raced scores 0.
- To change the table for one night, use **Points → Change points for tonight**. To change it for good, edit `PROVISIONAL_POINTS` in `app/lib/raceNight/config.ts`.

Points can only be added once. If you correct a result afterwards, the app adds just the difference. Skip this step for a night whose points were already typed into Sanity by hand.

### Season totals

`app/lib/raceNight/config.ts` maps each series, by name, to a number field on `player`:

| Series          | Field                 |
| --------------- | --------------------- |
| Most Wanted     | `mwScore`             |
| Empire Fall     | `efScore`             |
| NYC Spring 2025 | `score` (assumed)     |

Any other series, including Home for the Holidays, shows the night's points but can't add them to a total. To set one up:

1. Add a number field to `cms/schemaTypes/player.tsx` and deploy the Studio.
2. Add its name to `SCORE_FIELDS`, and the series to `SERIES_SCORE_FIELD`, in `config.ts`.
3. Deploy the site. Nights already run can still be added: open the event and go to **Points**.

## How it works

- Every tap is saved in the phone's `localStorage` first. The whole night is then sent to `/api/race-night/sync`, so a retry or a late request can't do harm.
- The server writes only `heats` on the event, new `player` documents, the mapped season field, and `raceNight.<eventId>`. That last one holds registrations, lap times and sync state. The dot in its ID hides it from anyone without a token.
- Writes check the document revision. If something changed in between, the server looks again and asks rather than overwriting.
- Open event pages check `/api/race-live` every 10 seconds on race night, and refresh when there are new results. Expect 5 to 20 seconds.
- Times come from timestamps, so a locked screen or a reload doesn't stop the clock.
- For a timing system, implement `LapSource` in `app/lib/raceNight/lapSource.ts` and use it in `app/race-night/RunHeat.tsx`.

## Tests

Node 22.18 or later:

```sh
node --import ./tests/race-night/register.mjs --test tests/race-night/*.test.ts
```

Three tests check the rules against the real Imperium, Carthage and NOS brackets. They're skipped until you save those brackets as fixtures, which contain rider IDs only:

```sh
node tests/race-night/export-fixtures.mjs
```
