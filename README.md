# RallyKat

The website for [RallyKat](https://www.instagram.com/rallykatworldwide/), an open source, closed course bike race. Racing is head-to-head in single-elimination brackets on a short course that's as fun to watch as it is to race.

The site covers:

- **Events**: upcoming and past races grouped by series, with a countdown to the next one. The homepage has a looping background video set from the CMS.
- **Brackets and courses**: heat-by-heat results and a GPX course map for each event.
- **Players and leaderboard**: rider pages and the season standings.
- **Rider accounts**: sign up, then build a public profile with a name, nickname, bio, profile picture, bike photo, emoji, color and racing style.

## Stack

| Piece        | What it does                                                                                       |
| ------------ | -------------------------------------------------------------------------------------------------- |
| Next.js 15   | App Router, React 19, TypeScript, CSS Modules                                                      |
| Sanity       | Content: events, heats, players, series and site settings. The Studio lives in [`cms/`](cms/)      |
| Supabase     | Auth, plus a `profiles` table and a `profile-images` storage bucket for rider profiles             |
| Mapbox GL    | Course maps                                                                                        |
| Netlify      | Hosting (`netlify.toml`, `@netlify/plugin-nextjs`)                                                 |

Fonts: Source Code Pro and Fenix are self-hosted with `next/font` (see `app/layout.tsx`). Antique Olive Nord ships in `public/fonts/`. Design tokens (colors, radii, glow) are CSS variables in `app/globals.css`.

## Local development

You need Node 22 or later.

```sh
npm install
cp .env.example .env.local   # then fill in the values below
npm run dev                  # http://localhost:3000
```

### Environment variables

All of these are `NEXT_PUBLIC_`, so they're inlined at build time. Restart `npm run dev` (or redeploy) after changing them.

| Variable                                | Required | Notes                                                                                                         |
| --------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SANITY_ID`                 | Yes      | Sanity project ID (`vfgeo3o3`)                                                                                 |
| `NEXT_PUBLIC_SANITY_DATASET`            | Yes      | `production`                                                                                                  |
| `NEXT_PUBLIC_MAPBOX_TOKEN`              | Yes      | Public Mapbox token for course maps                                                                           |
| `NEXT_PUBLIC_SUPABASE_URL`              | No       | Supabase project URL. Without it (and the key below), the site still works but account pages show a notice.  |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`  | No       | Publishable key (`sb_publishable_…`), or set `NEXT_PUBLIC_SUPABASE_ANON_KEY` to the legacy anon key instead. **Never** use the secret or `service_role` key. |
| `NEXT_PUBLIC_SUPABASE_OAUTH_PROVIDERS`  | No       | Comma-separated OAuth providers to show on the login page, e.g. `google,apple`                               |
| `NEXT_PUBLIC_SITE_URL`                  | Yes      | Required in production. Canonical site URL without a trailing slash, e.g. `https://<your-domain>`. Used for page metadata (canonical, `og:url`) and as a fallback when building auth redirect URLs. On Netlify it falls back to the site's `URL`; anywhere else, leaving it unset makes metadata point at `http://localhost:3000`. |

### Scripts

| Command         | What it does                     |
| --------------- | -------------------------------- |
| `npm run dev`   | Dev server on port 3000          |
| `npm run build` | Production build                 |
| `npm start`     | Serve the production build       |

## Content: Sanity Studio

The Studio is a separate app with its own dependencies.

```sh
cd cms
npm install
npm run dev      # http://localhost:3333
npm run deploy   # publishes the hosted Studio (studioHost "rallykat")
```

Editors sign in with their Sanity account. Published changes show up on the site within a few minutes; pages are cached and revalidated in the background.

### Homepage video

Open **Site Settings** (pinned at the top of the Studio) and use the **Homepage video** tab:

- **Background video**: MP4 (H.264) or WebM.
- **Poster image**: shown while the video loads, on slow connections, and to visitors who prefer reduced motion.
- **Screen effect**: CRT scanlines (default), VHS tape, LCD pixel grid or none. Plus **Effect intensity** (0–100) and **Video dimming** (0–90) to keep the text over the video readable.

The **Homepage text** tab has an optional headline and the event info line ("@ WILLOUGHBY PLAYGROUND…"). Leave the event info blank to use the default.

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

Apply it either way:

- **SQL editor**: paste each file from `supabase/migrations/` into **SQL Editor** in the dashboard, oldest first, and run it.
- **CLI** (`db push` targets the local database unless you pass `--remote`):

  ```sh
  npx supabase login
  npx supabase link --project-ref <your-project-ref>
  npx supabase db push --remote
  ```

Add new schema changes as new files in `supabase/migrations/`. Don't edit ones that have already been applied.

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

### 7. Link an account to a Sanity player

Riders who have raced already have a `player` document in Sanity. Until it's connected to their account, they appear twice on `/players`. Connecting them merges the two entries and adds their scores and race history to their profile:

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

## Deploying to Netlify

Netlify builds with `npm run build` (see `netlify.toml`). Under **Site configuration → Environment variables**, add:

- `NEXT_PUBLIC_SANITY_ID`
- `NEXT_PUBLIC_SANITY_DATASET`
- `NEXT_PUBLIC_MAPBOX_TOKEN`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`)
- `NEXT_PUBLIC_SUPABASE_OAUTH_PROVIDERS` (optional)
- `NEXT_PUBLIC_SITE_URL`: the production URL. If it's missing, the build falls back to Netlify's `URL`.

These are baked in at build time, so trigger a new deploy after changing any of them. Also add the production and deploy-preview URLs to Supabase's redirect URLs (step 3 above).

## Routes

| Route                     | What's there                                                                         |
| ------------------------- | ------------------------------------------------------------------------------------ |
| `/`                       | Homepage: background video, next event and countdown, events by series             |
| `/events/[event]`         | Event: bracket and course map                                                        |
| `/players`                | Everyone, searchable: Most Wanted standings first, then other players and accounts that have picked a username |
| `/players/[player]`       | A player's stats and results. Redirects to `/u/[username]` if they have a linked account.      |
| `/leaderboard`            | Season leaderboard                                                                   |
| `/map`                    | Every course on one map                                                              |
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
| `/u/[username]/opengraph-image`, `/players/[player]/opengraph-image` | Link preview images (PNG), drawn by `app/lib/riderCard.tsx` |
| `/api/players`            | JSON: all players                                                                    |
| `/api/gpx-files`          | JSON: event course maps                                                              |

`middleware.ts` runs on `/u/[username]`, where it only tidies up or rejects the username, and on `/account`, `/login`, `/signup`, `/forgot-password` and `/auth/*`. It refreshes the Supabase session on those and sends signed-out visitors from `/account` to `/login`. Every other page stays static and cacheable. The nav only loads the Supabase client for visitors who have a session cookie, and so does the "Edit profile" button that riders see on their own page.

## Project layout

```
app/
  (events)/          homepage
  account/           profile editor
  auth/              auth route handlers and server actions
  components/        Nav, HeroVideo, ProfileEditor, RiderProfile, Auth, Form, Bracket, …
  lib/
    sanity.ts        Sanity client and GROQ queries
    account.ts       loads one account and its results for /u/[username]
    riderCard.tsx    link preview image for a rider
    profile.ts       profile types, validation, racing styles
    riders.ts        merges Sanity players and accounts for /players
    supabase/        browser / server / public clients and middleware helper
  u/[username]/      public profiles
cms/                 Sanity Studio (schemas in cms/schemaTypes)
supabase/
  migrations/        database schema, RLS policies and storage bucket
  templates/         auth email templates
  config.toml        local Supabase config
public/              static files: fonts, GPX tracks, icons
```
