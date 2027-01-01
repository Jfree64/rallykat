# RallyKat

The website for [RallyKat](https://www.instagram.com/rallykatworldwide/), an open source, closed course bike race. Racing is head-to-head in single-elimination brackets on a short course that's as fun to watch as it is to race.

The site covers:

- **Events**: upcoming and past races grouped by series, with a countdown to the next one. The homepage has a looping video set from the CMS.
- **Brackets and courses**: heat-by-heat results and a GPX course map for each event. Riders can vote for the course.
- **Mapmaker**: draw a course on satellite imagery, export it as GPX or an Instagram video, and add it to an event.
- **Players and leaderboard**: rider pages, and standings for each series and all-time.
- **Race night**: organizers run a race from a phone, from registration to published results.
- **Rider accounts**: sign up, then build a public profile with a name, nickname, bio, profile picture, bike photo, 3D bike, gear ratio, race number, emoji, color and racing style. Anyone can save it as a foil [rider card](#rider-cards).

## Stack

| Piece        | What it does                                                                                       |
| ------------ | -------------------------------------------------------------------------------------------------- |
| Next.js 15   | App Router, React 19, TypeScript, CSS Modules                                                      |
| Sanity       | Content: events, courses, heats, players, series, docs and site settings. The Studio lives in [`cms/`](cms/) |
| Supabase     | Auth, course votes, plus a `profiles` table and a `profile-images` storage bucket for rider profiles |
| Mapbox GL    | Course maps                                                                                        |
| three.js     | 3D bikes on rider profiles, loaded only when one scrolls into view                                 |
| Netlify      | Hosting (`netlify.toml`, `@netlify/plugin-nextjs`)                                                 |

### Design

The site is printed in flat inks on black, two to a page. Colors, borders and fonts are CSS variables in `app/globals.css`.

- **Ink**: `data-ink="orange"` (or `acid`, `yellow`, `magenta`, `red`, `paper`) on a page's `<main>` sets `--ink` and `--ink-2` for everything in it, plus the nav, its logo and the footer. It works on smaller parts too, which is how each series gets its own color. `--ink-2` is for lines and shapes: some of them are too dark to read as text.
- **Type**: Antique Olive Nord Italic (`--font-display`) for anything big, and Archivo (`--font-text`) for the rest, from condensed to expanded with `font-stretch`. Both are self-hosted with `next/font` in `app/layout.tsx`. Link previews read Nord from `public/fonts/`.
- **`app/components/acid/`**: `Fit` sets a line of Nord to exactly the width of its container, `Liquid` stirs type or a checkered flag with the pointer (WebGL, one per page at most), `LiquidPattern` is a still version in SVG, `LinePrint` prints a photo or video in lines of one ink, and `CourseMark` draws a race's course as an emblem.

## Local development

You need Node 22 or later.

```sh
npm install
cp .env.example .env.local   # then fill in the values below
npm run dev                  # http://localhost:3000
```

### Environment variables

All of these are `NEXT_PUBLIC_`, so they're inlined at build time. Restart `npm run dev` (or redeploy) after changing them.

Git worktrees don't get `.env.local`, so without a copy of it they have no login. Conductor copies `.env*` from the repository's root folder into each new workspace: keep `.env.local` there.

| Variable                                | Required | Notes                                                                                                         |
| --------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SANITY_ID`                 | Yes      | Sanity project ID (`vfgeo3o3`)                                                                                 |
| `NEXT_PUBLIC_SANITY_DATASET`            | Yes      | `production`                                                                                                  |
| `NEXT_PUBLIC_MAPBOX_TOKEN`              | Yes      | Public Mapbox token for course maps                                                                           |
| `NEXT_PUBLIC_SUPABASE_URL`              | No       | Supabase project URL. Without it (and the key below), the site still works but account pages show a notice.  |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`  | No       | Publishable key (`sb_publishable_…`), or set `NEXT_PUBLIC_SUPABASE_ANON_KEY` to the legacy anon key instead. **Never** use the secret or `service_role` key. |
| `NEXT_PUBLIC_SUPABASE_OAUTH_PROVIDERS`  | No       | Comma-separated OAuth providers to show on the login page, e.g. `google,apple`                               |
| `NEXT_PUBLIC_SITE_URL`                  | Yes      | Required in production. Canonical site URL without a trailing slash, e.g. `https://<your-domain>`. Used for page metadata (canonical, `og:url`) and as a fallback when building auth redirect URLs. On Netlify it falls back to the site's `URL`; anywhere else, leaving it unset makes metadata point at `http://localhost:3000`. |

To run races from `/race-night` and make course maps on `/map`, also set these. They're server-only, so never give them a `NEXT_PUBLIC_` prefix:

| Variable                 | Notes                                                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `ORGANIZER_EMAILS`       | Comma-separated emails of the organizers' RallyKat accounts. They can run races, open `/map`, and save courses and add them to events. Their email has to be confirmed. |
| `SANITY_API_WRITE_TOKEN` | Sanity API token with **Editor** permission, from [sanity.io/manage](https://www.sanity.io/manage) → API → Tokens. Without it, the app uses `SANITY_WRITE_TOKEN` if that's set. |

### Scripts

| Command         | What it does                     |
| --------------- | -------------------------------- |
| `npm run dev`   | Dev server on port 3000          |
| `npm run build` | Production build                 |
| `npm start`     | Serve the production build       |
| `npm test`      | Tests for scoring and standings  |
| `npm run carry-over` | Moves old season totals to their series. A dry run unless you add `-- --write`. See [Points](#points). |
| `npm run move-courses` | Moves older races' own courses to Course documents. A dry run unless you add `-- --write`. See [Courses](#courses). |

## Content: Sanity Studio

The Studio is a separate app with its own dependencies.

```sh
cd cms
npm install
npm run dev      # http://localhost:3333
npm run deploy   # publishes the hosted Studio (studioHost "rallykat")
```

Editors sign in with their Sanity account. Published changes show up on the site within a few minutes; pages are cached and revalidated in the background.

### Courses

A **Course** is a GPX file with a name, a length, a type, a difficulty and a feature: whatever stands out about it, such as a jump. Any number of races can use the same one, and changing it changes it for all of them. The site measures the length from the file unless someone types one in. Make and change courses on [`/map`](#mapmaker) or in the Studio.

Each event has either:

- a **Course**, picked in the Studio or on `/map`, or
- **Courses to vote on**: 3 to 6 of them, with **Course** left empty.

**How a vote works**

- It opens on the race's page when the race is announced, a week before, and the homepage links to it. It closes at 8 PM New York time the night before the race, unless **Voting closes** says otherwise.
- Anyone with an account gets one vote, and can change it until voting closes. Everyone sees the count, but not who voted for what.
- The first visit to the race's page after closing fills in **Course** with the winner. That needs `SANITY_API_WRITE_TOKEN`; without it the page still says who won.
- If it's a tie, or nobody voted, pick the **Course** yourself. Picking one during the vote ends it.

**Older races** used to keep their own copy of a course on the event. The site no longer reads those, so move them to courses **before** deploying the version that added this script. It's safe to do while the version before it is live:

1. Run `npm run move-courses`. It lists the courses it would make and anything it can't move, and changes nothing.
2. Run `npm run move-courses -- --write` to save. This needs `SANITY_API_WRITE_TOKEN` (or `SANITY_WRITE_TOKEN`). It saves a backup to `backups/` first, and saves everything or nothing. Running it again only moves what's left.
3. Deploy the site, then the Studio.

### Race flyers

Each event has a **Flyer** image: use the Instagram flyer (3:4, at least 1080 px wide). It shows on the homepage, in the event list and on race day in the calendar. Races without one show their course, or a pattern, with their name.

You can add a flyer early. Like the race's name, it stays hidden on the site until a week before the race.

### Points

Points are kept per race, in the event's **Results and points**: one row per rider with their race points, place, bonus and what the bonus was for. That's the only record. Season and all-time totals are added up from it whenever a page loads, so to fix a mistake, fix the row.

- Everyone who races gets **1** for showing up.
- Each win is **1** more, until a rider's first loss. Wins in redemption heats don't count.
- The podium adds **3, 2 and 1** for 1st, 2nd and 3rd. Winning the final isn't also a win. So on a night with three rounds before the final, someone who never lost before it ends up with 7, 6 or 5. A redemption rider adds the same 3, 2 or 1 to what they had. A final of two has no 3rd place.
- A bonus, usually **1**, goes on top.

The numbers are in [`app/lib/points/defaultRules.ts`](app/lib/points/defaultRules.ts). To score one series differently, fill in its **Points rules** in the Studio. Changing them doesn't touch results that are already in.

A race counts for the series that lists it under **Events**. For a new series, create it in the Studio and add its races: it gets a leaderboard as soon as a race has results, and the newest series with points is the one `/leaderboard` opens on.

Seasons from before this have their totals in the series' **Carried-over points**. Their races don't have results, and the site ignores any they're given, because the totals already include them.

#### Going live

Any order works without breaking the site, but this one makes sense:

1. Deploy the Studio (`cd cms && npm run deploy`), for the new fields.
2. Set the race night variables in Netlify, then deploy the site. It looks the same as before until there's new data.
3. Move the old scores, below.

#### Moving the old scores

Most Wanted, Empire Fall and Season 1 were typed into fields on each player. Until they're moved, the site reads them from there. To move them:

1. Deploy the Studio, so the new fields exist.
2. Do a dry run. It prints the standings before and after, and changes nothing. `.env.local` needs the two Sanity variables.

   ```sh
   npm run carry-over
   ```

   Season 1 goes to NYC Spring 2025. If a series isn't found by name, say which one it is with `--season-1 "<series>"`, `--empire-fall "<series>"` or `--most-wanted "<series>"`.
3. Run `npm run carry-over -- --write` to save. This needs `SANITY_API_WRITE_TOKEN` (or `SANITY_WRITE_TOKEN`). It saves a backup to `backups/` first, saves everything or nothing, and skips seasons that are already moved, so it's safe to run again.

It never changes the players. To undo it, clear **Carried-over points** and **Carried over from** on the series.

### Docs

**Docs** holds the guide to running a RallyKat race: race format, materials, course design and promotion. Published pages show up on the site under `/docs`, each at its own address from its slug (`/docs/single-elimination`). Moving a page to another parent doesn't change its address, but changing its slug does.

- Pages nest. A page with subpages opens a list, with the page itself at the top; any other page opens straight in the editor.
- To add a subpage, open its parent's list and press **+**. If the parent has no subpages yet, press **+** in **Docs** and pick the **Parent page** yourself.
- **Order** sets a page's position among its neighbors.
- A page with no **Body** is marked "Soon" and isn't linked, unless one of its subpages has a body.
- **To do** is for what's missing or unchecked. It shows under the page's name in the Studio, never on the site. Clear it when the page is done.

### Homepage video

Open **Site Settings** (pinned at the top of the Studio) and use the **Homepage video** tab:

- **Background video**: MP4 (H.264) or WebM.
- **Poster image**: shown while the video loads, on slow connections, and to visitors who prefer reduced motion.
- **Screen effect**: CRT lines (default), VHS tape, LCD pixel grid or none. Plus **Effect intensity** (0–100) and **Video dimming** (0–90).

The site prints the video in black and white lines that get thicker where the picture is lighter, and the pointer smears it (`app/components/HeroVideo/AcidCanvas.tsx`). The smearing needs the site's origin in the Sanity project's CORS origins. Anywhere else, such as a deploy preview, the video looks the same but doesn't smear. The VHS and LCD effects replace the lines.

The **Homepage text** tab has the **Homepage title** and the event info line ("@ PULASKI PLAYGROUND…"). The title is the big line at the top of the page, with the next race named below the video. Leave it blank to show the race's name there instead, or "Next race TBA" when nothing is scheduled. Leave the event info blank to use the default.

**Keep the video small.** Most visitors are on their phones at the race, so the video is meant to be low-res. The screen effect hides the low resolution and makes it look deliberate. Aim for:

- about 360p tall or lower, 24 fps
- an 8–20 second seamless loop, no audio
- under 2–3 MB

To convert any clip with [ffmpeg](https://ffmpeg.org/):

```sh
ffmpeg -i input.mov -t 15 -an -vf "scale=-2:360,fps=24" -c:v libx264 -preset slow -crf 30 -pix_fmt yuv420p -movflags +faststart hero.mp4
```

`-t 15` keeps the first 15 seconds. Raise `-crf` (e.g. 32–35) to make the file smaller. `-movflags +faststart` lets playback start before the whole file has downloaded.

To grab a matching poster frame:

```sh
ffmpeg -i hero.mp4 -frames:v 1 -q:v 3 hero-poster.jpg
```

## Accounts: Supabase

Accounts are optional. If the Supabase variables aren't set, the site builds and runs normally and the account pages show an "Accounts aren't available yet" notice.

### 1. Create a project

Create a project at [supabase.com](https://supabase.com/dashboard). Under **Project Settings → API**, copy the project URL and the **publishable** key (or the legacy **anon** key) into `.env.local` and Netlify.

### 2. Apply the database migration

`supabase/migrations/` creates:

- the `public.profiles` table, with row-level security: riders can only edit their own profile, and a profile only becomes public once it has a username (set during onboarding on `/account`). Until then only its owner can read it.
- check constraints that repeat the form validation in `app/lib/profile.ts`, so direct API writes can't skip it: username format and reserved usernames (keep the list in sync with `RESERVED_USERNAMES`), emoji, field lengths and image paths
- a trigger that creates an empty profile row for every new user
- the public `profile-images` storage bucket (JPEG, PNG or WebP, up to 5 MB). Riders can only write inside their own folder.
- the `public.course_votes` table, and the two functions that vote and count. Nobody can read the table directly, so votes stay private.

Apply it either way:

- **SQL editor**: paste each file from `supabase/migrations/` into **SQL Editor** in the dashboard, oldest first, and run it.
- **CLI** (`db push` targets the local database unless you pass `--remote`):

  ```sh
  npx supabase login
  npx supabase link --project-ref <your-project-ref>
  npx supabase db push --remote
  ```

Add new schema changes as new files in `supabase/migrations/`. Don't edit ones that have already been applied.

Apply new migrations **before** deploying the code that uses them. The site selects profile columns by name, so `/account` and `/u/[username]` fail while one is missing. Without `*_course_votes.sql`, races with a vote show the courses but nobody can vote.

### 3. Auth URL configuration

In **Authentication → URL Configuration**:

- **Site URL**: your production URL, `https://<your-domain>`
- **Redirect URLs**: every origin that sends people through auth:
  - `https://<your-domain>/**`
  - `http://localhost:*/**` (local dev on any port)
  - `https://*--<your-netlify-site>.netlify.app/**` (deploy previews and branch deploys)

Use a single `*` in the host. Never put `**` in the host part of a redirect URL: it also matches `.` and `/`, so it would allow hosts you don't control.

Email links and OAuth redirects to any URL that's not on this list fall back to the Site URL.

Under **Authentication → Sign In / Providers → Email**, keep **Confirm email** on and set the minimum password length to **8** to match the forms.

### 4. Email delivery (custom SMTP)

Required before riders can sign up. Supabase's built-in sender only delivers to members of your Supabase team, at 2 emails an hour, on every plan. On the Free plan it also locks the email templates, so set up SMTP before step 5.

Use any SMTP provider and add its details under **Authentication → Emails → SMTP Settings**, with a sender address on a domain you've verified with the provider. Then raise the email limit under **Authentication → Rate Limits**.

If the domain uses Namecheap email forwarding, pick a provider that verifies with only TXT and CNAME records. Resend needs an MX record, and Namecheap only allows one after you switch **Mail Settings** from Email Forwarding to Custom MX, which stops the forwarding.

### 5. Email templates

The templates in `supabase/templates/` use one-time `token_hash` links, so a link opened in a phone's mail app works even if you requested it in a different browser. The default Supabase templates don't: they use a one-browser code flow.

In the dashboard, open **Authentication → Emails → Templates**. For each row below, pick the template, paste in the subject and the contents of the file, and save:

| Dashboard template   | File                 | Subject                           |
| -------------------- | -------------------- | --------------------------------- |
| Confirm signup       | `confirmation.html`  | Confirm your RallyKat account     |
| Magic Link           | `magic_link.html`    | Your RallyKat sign-in link        |
| Reset Password       | `recovery.html`      | Reset your RallyKat password      |
| Change Email Address | `email_change.html`  | Confirm your new RallyKat email   |
| Invite user          | `invite.html`        | You're invited to RallyKat        |

Sign-up, magic link and password reset emails link back to the site the rider requested them from (`/auth/callback?…&token_hash=…`): a deploy preview, or a local server on any port. If that origin isn't in the redirect URLs from step 3, they link to the Site URL instead (`/auth/confirm?…`). Invite and email-change emails always use the Site URL. After the link is verified, riders land on `/account`, except password reset links, which land on `/auth/update-password`. The local stack picks the templates up automatically from `supabase/config.toml`.

Don't use `npx supabase config push` to upload them unless you've edited `config.toml` first. It pushes the whole auth config, including the localhost Site URL.

### 6. OAuth providers (optional)

1. Enable a provider (e.g. Google or Apple) under **Authentication → Sign In / Providers**. In the provider's own console, set the callback URL to the one Supabase shows (`https://<project-ref>.supabase.co/auth/v1/callback`).
2. List it in `NEXT_PUBLIC_SUPABASE_OAUTH_PROVIDERS`, e.g. `google,apple`, so the login page shows its button.

After the provider signs someone in, they come back through `/auth/callback`.

To run Google sign-in on your own domain instead of `<project-ref>.supabase.co`, also set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (server-only) and add `https://<your-domain>/auth/google/callback` to the client's redirect URIs in Google. Keep the Supabase redirect URI too: deploy previews and localhost still use it, because Google doesn't allow wildcards. The same client ID must be set on Supabase's Google provider.

For Google, set the OAuth app's audience to **External** and publish it. While it's in testing, only the test users you list can sign in. Google also refuses sign-ins from in-app browsers such as Instagram's, so the site hides its button there and riders use email (`app/lib/oauthProviders.ts`).

### 7. Link accounts to Sanity players

Riders who have raced already have a `player` document in Sanity. Linking merges the two entries on `/players` and adds their scores and race history to their profile.

**By Instagram (automatic).** When a rider's Instagram on `/account` matches a player's **Instagram Handle** in the Studio, they're linked. Case, `@` and full instagram.com links don't matter. If the Instagram on `/account` is blank, their username is matched instead. It happens on read (`app/lib/playerLink.ts`), so nothing is stored: changing the handle to something else unlinks them. Players with no handle in the Studio can't be matched, so fill it in there.

Nobody checks that the handle is really theirs. If two accounts use the same one, the older account gets the results.

**By hand.** This overrides the Instagram match. Use it for riders without Instagram, or to give results back to the right person:

1. In the Studio, open the player and copy its document ID (the `_id`, from the document's **Inspect** menu or the end of the URL).
2. In Supabase, open **Table Editor → profiles**, find the rider by `username` and paste the ID into `player_id`.

Riders can't change `player_id` themselves. Each player can be linked to one account at most.

### Local Supabase (optional)

To work on accounts without touching the hosted project, run the whole stack locally in Docker:

```sh
npx supabase start    # first run downloads the Docker images
npx supabase status   # prints the API URL and keys
```

Set `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321` and the local publishable (or anon) key in `.env.local`. The local stack applies `supabase/migrations/` on start (`npx supabase db reset` re-applies them from scratch) and uses `supabase/config.toml`.

- **Studio**: http://127.0.0.1:54323
- **Mailpit**: http://127.0.0.1:54324. Every auth email (confirmations, magic links, password resets) lands here instead of being sent.

Stop the stack with `npx supabase stop`.

## Rider cards

`/u/[username]/card` turns a rider's profile into a foil playing card for Instagram, sized for a story (1080×1920) or a post (1080×1350). It's public, and it's what Share opens on a profile. The front has their photo, race number, racing style and bike, which stands in a 3D room behind the card. The back has their stats, best times and results. It saves as:

- **Picture** (PNG): one side, with the bike standing still.
- **Video** (MP4): an 8-second loop. The bike turns, the card flips to the back, and it flips home. Needs a browser that can encode H.264.
- **GIF**: the same loop, 480 pixels wide. For chats, because Instagram doesn't play GIFs.

Everything is made in the browser and nothing is uploaded. With a mouse, the preview leans and lights up under the pointer.

The code is in `app/components/RiderCard/`:

- `card.ts` picks what goes on the card, on the server.
- `art.ts` prints each side on a canvas, twice: in ink, and as a mask of which parts are foil.
- `shader.ts` and `scene.ts` light it with WebGL. The foil is a diffraction grating whose grooves follow the rider's own liquid pattern, so no two riders' cards shine the same.
- `loop.ts` is the animation, and `files.ts` makes the files.

Lap and heat times come from heats timed in the race night app. Until a rider has one, the back leaves them out.

## 3D bikes

Riders can build a 3D bike on `/account`: road, track, mountain, basket, BMX, polo or cargo, with a choice of handlebars, wheels, hardware, colors, underglow and a logo. It spins on their profile next to their gear ratio.

The models are smooth. The pixel look comes from `app/components/Bike/BikeScene.ts`, which draws them about 320 pixels wide with flat shades and an outline, then scales that up.

[`scripts/bikes.py`](scripts/bikes.py) draws the models and exports them with headless [Blender](https://www.blender.org/) 4.2 or later. The results are committed in `public/bikes/`, so you only need Blender to change them:

```sh
blender -b --factory-startup -P scripts/bikes.py                  # all of them
blender -b --factory-startup -P scripts/bikes.py -- --only track  # just one
```

On a Mac, `blender` is `/Applications/Blender.app/Contents/MacOS/Blender`. Add `--sheet <folder>` after the `--` to render larger previews of the options.

Logos go on the downtube, or on the box of the cargo bike. `app/lib/bikeLogo.ts` shrinks the upload in the browser to a PNG of at most 96×16 pixels, usually 1–2 KB, and it's saved as a `data:` URL in `profiles.bike_logo`. There's no file in storage.

To add an option, such as new handlebars:

1. Draw it in `scripts/bikes.py` as a part named `bars_<name>` or `wheels_<name>`, then export.
2. Add the name to `app/lib/bike.ts`.
3. Allow it in the database: add a migration that updates the check constraint from `*_profile_bike*.sql`.

## Mapmaker

`/map` shows every course. Only accounts in `ORGANIZER_EMAILS` can open it, and only they get a link to it in the header, where it's a pin on phones. They can also use it to:

- **Draw** a course on satellite imagery, or **Edit** one that's there. Click to add points, drag to move them, and drag the dot between two points to add a bend. Right-click or Backspace deletes a point. Drawn and uploaded courses stay in that browser until you save them.
- **Upload** or **download** a GPX file.
- **Make a video**: an MP4 shaped for a reel, post or square. It's made in the browser (`app/map/recordVideo.ts`) and needs one that can encode H.264, such as Chrome, Edge or Safari. There are two kinds:
  - **Full video**: the course's name with **Forwards** or **Reverse**, its line stacked up with its length, difficulty, type and feature, the map, then RallyKat.nyc. The stack and the map share one full turn. Forwards is the order the course was drawn in. Stats that aren't filled in are left out. It starts in the colors of the newest race's series, and Color 1 and Color 2 change them. The scenes are drawn in `app/map/film/`.
  - **Just the map**: one full turn, which loops.
- **Change a saved course's details**: its type, difficulty, length and feature. Leave the length empty to use the one measured from the map. **Save changes** changes them for every race that has the course.
- **Save course**, so any race can use it or put it up for a [vote](#courses). When you edit a saved course, **Update course** changes it for every race that has it, and **Save as new** leaves the original alone.
- **Add to event**, for saved courses. It replaces any course the event had, and ends its vote.

Saving and adding need `SANITY_API_WRITE_TOKEN`. Both publish right away. If the course or event has unpublished changes in the Studio, the draft is changed too.

Courses under **Secret** haven't been in an announced race yet. Once a race with the course is announced, a week before, it isn't secret any more, and using it again for a secret race doesn't change that. Nothing public says that the secret race uses it.

## Race night

`/race-night` runs a race from a phone: registration, bonuses, the draw, lap times, results and points. It keeps working without a signal and catches up later. Only accounts in `ORGANIZER_EMAILS` can open it or save anything. How to set it up and use it is in [`docs/race-night.md`](docs/race-night.md).

## Deploying to Netlify

Netlify builds with `npm run build` (see `netlify.toml`). Under **Site configuration → Environment variables**, add:

- `NEXT_PUBLIC_SANITY_ID`
- `NEXT_PUBLIC_SANITY_DATASET`
- `NEXT_PUBLIC_MAPBOX_TOKEN`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`)
- `NEXT_PUBLIC_SUPABASE_OAUTH_PROVIDERS` (optional)
- `SANITY_API_WRITE_TOKEN` and `ORGANIZER_EMAILS` (optional, for race night, `/map` and saving the winner of a course vote). Mark them as secret, and include **Functions** in their scope.
- `NEXT_PUBLIC_SITE_URL`: the production URL. If it's missing, the build falls back to Netlify's `URL`.

These are baked in at build time, so trigger a new deploy after changing any of them. Also add the production and deploy-preview URLs to Supabase's redirect URLs (step 3 above).

## Routes

| Route                     | What's there                                                                         |
| ------------------------- | ------------------------------------------------------------------------------------ |
| `/`                       | Homepage: video, next event and countdown, events by series or on a calendar         |
| `/events/[event]`         | Event: bracket, course map and course vote. Picking a rider shows their stats and a link to their profile. |
| `/players`                | Everyone, searchable, by name: players plus accounts that have picked a username |
| `/players/[player]`       | A player's stats and results. Redirects to `/u/[username]` if they have a linked account.      |
| `/leaderboard`            | Standings for the current series: the newest one with points                         |
| `/leaderboard/[series]`   | A series by its slug, or `/leaderboard/all-time`                                     |
| `/race-night`             | The organizer app. Signed-in organizers only                                         |
| `/map`                    | Every course in 3D, plus tools to draw one, make a video, save it and add it to an event. Signed-in organizers only |
| `/docs`                   | How to run a race, from **Docs** in the Studio                                       |
| `/docs/[slug]`            | One docs page, with the full list in a sidebar                                       |
| `/about`                  | About RallyKat and local chapters                                                    |
| `/login`                  | Log in with a password, magic link or OAuth                                          |
| `/signup`                 | Create an account                                                                    |
| `/forgot-password`        | Request a password reset email                                                       |
| `/auth/callback`          | OAuth and PKCE (`?code=`) return URL                                                 |
| `/auth/confirm`           | Email links (`?token_hash=&type=`)                                                   |
| `/auth/update-password`   | Set a new password after a reset link (requires a session)                           |
| `/auth/signout`           | Sign out (POST only)                                                                 |
| `/auth/error`             | Explains failed or expired auth links                                                |
| `/account`                | Edit your profile. Signed-in only. The first visit asks for a username and name.     |
| `/u/[username]`           | A rider's public profile, with their stats and results if linked to a player         |
| `/u/[username]/card`      | Their rider card, to save as a picture, GIF or video                                 |
| `/u/[username]/opengraph-image`, `/players/[player]/opengraph-image` | Link preview images (PNG), drawn by `app/lib/riderCard.tsx` |
| `/api/players`            | JSON: all players, with their points by season                                       |
| `/api/race-night/*`       | Reads and saves race nights. Organizers only                                         |
| `/api/race-live`          | Tells an open event page when there are new results                                  |

`middleware.ts` runs on `/u/[username]` and `/u/[username]/card`, where it only tidies up or rejects the username, and on `/map`, `/race-night`, `/api/race-night/*`, `/account`, `/login`, `/signup`, `/forgot-password` and `/auth/*`. It refreshes the Supabase session on those and sends signed-out visitors from `/account` to `/login`. Every other page stays static and cacheable. The nav only loads the Supabase client for visitors who have a session cookie, and so does the "Edit profile" button that riders see on their own page.

## Project layout

```
app/
  (events)/          homepage
  account/           profile editor
  auth/              auth route handlers and server actions
  components/        acid (type and graphics), Nav, HeroVideo, ProfileEditor, RiderProfile, RiderCard, Bike, Auth, Form, Bracket, CourseMap, …
  lib/
    sanity.ts        Sanity client and GROQ queries
    courseVote.ts    when a course vote is on, and who won
    points/          scoring and standings: plain functions, with tests
    raceNight/       bracket, timing and saving for the race night app
    docs.ts          loads the docs as a tree, and finds one page and its neighbors
    account.ts       loads one account and its results for /u/[username]
    riderCard.tsx    link preview image for a rider
    profile.ts       profile types, validation, racing styles
    bike.ts          3D bike options and gear ratios
    playerLink.ts    matches accounts to players by Instagram, username or player_id
    riders.ts        merges Sanity players and accounts for /players and /leaderboard
    supabase/        browser / server / public clients and middleware helper
  map/               the Mapmaker: drawing, video export and adding courses to events
  race-night/        the organizer app
  u/[username]/      public profiles
cms/                 Sanity Studio (schemas in cms/schemaTypes)
supabase/
  migrations/        database schema, RLS policies and storage bucket
  templates/         auth email templates
  config.toml        local Supabase config
public/              static files: fonts, GPX tracks, icons, 3D bikes
scripts/
  bikes.py           builds the 3D bikes with Blender
  carry-over-points.ts  moves old season totals to their series
  move-courses.ts    moves older races' own courses to Course documents
```
