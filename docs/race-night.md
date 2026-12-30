# Race night

`/race-night` runs a race from a phone: register riders, draw the bracket, time each heat, and publish results as they happen. It's for organizers only.

## Set up (once)

Do these before the first real race, in this order. Until then you can still use a practice night, once step 3 is done.

1. **Deploy the Studio schema.** Adds each race's **Results and points**, the series' **Points rules** and **Carried-over points**, heat times and the `raceNight` type. The site works the same before and after this.

   ```sh
   cd cms && npm install && npm run deploy
   ```

2. **Create a Sanity token.** In [sanity.io/manage](https://www.sanity.io/manage), open the project, then **API → Tokens → Add API token**. Name it `race-night` and pick **Editor**. Viewer can't write, and Editor is the lowest built-in role that can. If your plan has custom roles, use one that can read everything and create and update only `event`, `player`, `raceNight` and `course` documents, and upload files.

3. **Add two variables in Netlify**, under **Site configuration → Environment variables**. Mark both as secret, and make sure their scope includes **Functions**.

   | Variable                 | Value                                                                     |
   | ------------------------ | ------------------------------------------------------------------------- |
   | `SANITY_API_WRITE_TOKEN` | The token from step 2                                                     |
   | `ORGANIZER_EMAILS`       | Emails allowed in, separated by commas. They must match a RallyKat account. They can also open `/map`, save courses and add them to events |

   Never add a `NEXT_PUBLIC_` prefix to these: that would send them to every visitor.

   If `SANITY_WRITE_TOKEN` is already set from before, it's used when `SANITY_API_WRITE_TOKEN` isn't there. `COURSE_EDITORS` isn't used any more, so you can delete it.

4. **Redeploy the site.** A build only sees variables that were set before it started. To try this on a deploy preview, turn `ORGANIZER_EMAILS` on for **Deploy Previews** too, then retry that deploy. Then sign in, open `/race-night`, and run a practice night from start to finish.

5. **Install it.** In Safari use **Share → Add to Home Screen**; in Chrome use **Add to Home screen**. Open it once with a signal, so it can start without one later.

6. **Move the old season totals**, whenever you like. See [Moving the old scores](../README.md#moving-the-old-scores). New races count either way.

Race night needs no Supabase migration. The organizer signs in with a normal account and a confirmed email.

## Run a night

Once you're signed in, **Race night** is in the site's header. On a phone it's the stopwatch.

1. **Pick the event.** It has to be published in Sanity, and in a series for its points to count. If it already has heats that weren't entered here, the app asks before replacing them.
2. **Register.** Search and tap. For someone new, type their name and tap **New rider**. The bar at the bottom shows the bracket that count gives. Open **Racing tonight** to give someone a bonus: **+1 bonus** adds one for a costume, and tapping it again changes the points or the reason. The next bonus uses tonight's most common reason. You can also do this all night under **Points**.
3. **Draw.** It starts random. Drag a rider by the handle onto another to swap them, or drag a heat to move it with both its riders. You can also tap one, then the other. Shuffle again if you like. Heats that need redemption riders stay last. The order matters beyond round 1: the winners of heats 1 and 2 meet next, then 3 and 4, and so on. The bracket is public from the moment you tap **Start racing**. You can go back to add a late rider until the first heat has been run.
4. **Race.** Tap **Start**, then tap a rider's button each time they pass. The heat ends by itself after the last lap. Check who won and confirm.
5. **Finish.** Confirming the final puts everyone's points online with the results. Open **Points** to check them. Bonuses and fixes you make there go online too, right away.

When things go wrong:

| What happened                     | What to do                                                                                     |
| --------------------------------- | ---------------------------------------------------------------------------------------------- |
| Tapped the wrong rider            | **Undo**                                                                                       |
| Missed a tap                      | **DNF / end → End now**, then pick the winner                                                   |
| Didn't finish                     | **DNF / end**, then the rider                                                                  |
| Too close to call                 | Within 0.15 s the app won't guess. Pick the winner, or **Run it again**                          |
| Rider left                        | **Rider dropped out**, then bring someone back or call a walkover                              |
| Wrong winner, noticed later       | **Bracket**, the heat, **Change the result**. It lists any later heats that need running again |
| Points are wrong                  | Fix who won in **Bracket** and they follow. If the rules got it wrong, **Points**, the rider, **Race points** |
| No signal                         | Keep racing. The bar shows how many results are waiting, and they go up by themselves          |
| Phone died                        | Open the same event on another phone and take over from the last saved result                  |
| "Not saving: needs you"           | Another phone, or someone in the Studio, changed the results or points. Tap it and pick which to keep     |

Don't edit an event's heats or results in the Studio during a race, and don't publish an old draft of it afterwards: that would overwrite the results.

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
- If a rider leaves, anyone who's already out can take their place, such as the rider they just beat. That isn't a redemption heat, so their opponent's win still counts.
- Heats can be run out of order with **Run another heat**. A redemption heat can wait until after round 2 has started.

## Points

The rules are the same as everywhere on the site: see [Points](../README.md#points) in the README. In short, 1 for showing up, 1 for each win until a rider's first loss, 3, 2 or 1 more for the podium, plus bonuses.

- A win in a **redemption heat** adds nothing. That goes for both riders, so a rider whose first race is against a redemption rider gets 1 for showing up, win or lose.
- A **walkover** counts as a win. A no-show gets nothing. Someone who drops out later keeps what they had.
- A **two-up final** has no 3rd place. The riders who lost in the semi-finals keep what they had, which is 3 if they never lost before.
- If a series has its own **Points rules** in the Studio, the app uses the ones from when the race was opened on the phone.

Points go online when the last heat is decided, not before. If you reopen a heat, they come off the leaderboard until the night is finished again.

A series whose totals were typed in by hand (Most Wanted, Empire Fall, NYC Spring 2025) doesn't get points from the app, because its totals include every race already. The heats are still published. The app says so under **Points**.

## How it works

- Every tap is saved in the phone's `localStorage` first. The whole night is then sent to `/api/race-night/sync`, so a retry or a late request can't do harm.
- The server writes only `heats` and `results` on the event, new `player` documents, and `raceNight.<eventId>`. It works the results out from the whole night every time and replaces them in the same transaction as the heats, so sending a night twice can't count twice. That last one holds registrations, lap times and sync state. The dot in its ID hides it from anyone without a token.
- Writes check the document revision. If something changed in between, the server looks again and asks rather than overwriting. That includes results someone corrected in the Studio.
- Open event pages check `/api/race-live` every 10 seconds on race night, and refresh when there are new results. Expect 5 to 20 seconds.
- Times come from timestamps, so a locked screen or a reload doesn't stop the clock.
- For a timing system, implement `LapSource` in `app/lib/raceNight/lapSource.ts` and use it in `app/race-night/RunHeat.tsx`.

## Tests

```sh
npm test
```

`tests/race-night/history.test.ts` runs the real Imperium, Carthage and NOS brackets through the app, heat by heat, and checks that it scores them like the rest of the site. The brackets are in `app/lib/points/fixtures/`, with codes instead of names.
