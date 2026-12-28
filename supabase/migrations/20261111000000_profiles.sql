-- RallyKat rider profiles + profile image storage.
-- Keep column names and constraints in sync with app/lib/profile.ts.

-- ---------------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique,
  display_name text,
  nickname text,
  bio text,
  emoji text,
  color text,
  racing_style text,
  bike_name text,
  hometown text,
  instagram text,
  avatar_path text,
  bike_path text,
  -- Sanity `player` document _id. Linked by an admin; users cannot write it.
  player_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,24}$'),
  -- Same list as RESERVED_USERNAMES in app/lib/profile.ts.
  constraint profiles_username_not_reserved check (
    username not in (
      'about', 'account', 'admin', 'api', 'auth', 'events', 'leaderboard', 'login', 'logout',
      'map', 'me', 'moderator', 'new', 'null', 'players', 'profile', 'rallykat', 'root',
      'settings', 'signin', 'signout', 'signup', 'staff', 'support', 'u', 'undefined'
    )
  ),
  constraint profiles_display_name_length check (char_length(display_name) between 1 and 50),
  constraint profiles_nickname_length check (char_length(nickname) <= 30),
  constraint profiles_bio_length check (char_length(bio) <= 300),
  constraint profiles_emoji_length check (char_length(emoji) <= 16),
  -- No letters, digits or whitespace, except keycaps (1️⃣) and ℹ️, which isSingleEmoji allows.
  constraint profiles_emoji_not_text check (
    emoji !~ '(?!\u2139)[[:alpha:]]|[[:space:]]|[[:digit:]](?!\uFE0F?\u20E3)'
  ),
  constraint profiles_color_format check (color ~ '^#[0-9a-f]{6}$'),
  constraint profiles_racing_style_valid check (
    racing_style in (
      'full_send', 'smooth', 'tactician', 'drifter',
      'sprinter', 'technician', 'chaos', 'sandbagger'
    )
  ),
  constraint profiles_bike_name_length check (char_length(bike_name) <= 60),
  constraint profiles_hometown_length check (char_length(hometown) <= 60),
  constraint profiles_instagram_format check (instagram ~ '^[A-Za-z0-9._]{1,30}$'),
  -- Exactly what the uploader writes: <uid>/<kind>-<timestamp>.<webp|jpg>
  constraint profiles_avatar_path_owner check (avatar_path ~ ('^' || id::text || '/avatar-[0-9]+\.(webp|jpg)$')),
  constraint profiles_bike_path_owner check (bike_path ~ ('^' || id::text || '/bike-[0-9]+\.(webp|jpg)$'))
);

comment on table public.profiles is 'Public rider profiles, one per auth user.';

-- ---------------------------------------------------------------------------
-- Row level security + column privileges
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;

-- Rows stay private until onboarding sets a username (display_name may hold an
-- OAuth real name before then); owners can always read their own row.
drop policy if exists "Profiles are viewable by everyone" on public.profiles;
create policy "Profiles are viewable by everyone"
  on public.profiles for select
  to anon, authenticated
  using (username is not null or (select auth.uid()) = id);

drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- No delete policy: profiles go away with their auth user (on delete cascade).

-- Users may only write their own editable columns; player_id and timestamps
-- are managed by admins / triggers.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant insert (
  id, username, display_name, nickname, bio, emoji, color, racing_style,
  bike_name, hometown, instagram, avatar_path, bike_path
) on public.profiles to authenticated;
grant update (
  username, display_name, nickname, bio, emoji, color, racing_style,
  bike_name, hometown, instagram, avatar_path, bike_path
) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create or replace function public.handle_profile_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_profile_updated_at();

-- Create an empty profile for every new auth user.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    nullif(
      left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')), 50),
      ''
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill users that signed up before this migration.
insert into public.profiles (id)
select id from auth.users
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Storage: public bucket, users write only inside "<their uid>/"
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-images', 'profile-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users can view their own profile images" on storage.objects;
create policy "Users can view their own profile images"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'profile-images' and (storage.foldername(name))[1] = (select auth.uid()::text));

-- New object names must match the profile path format: <uid>/<kind>-<timestamp>.<webp|jpg>
drop policy if exists "Users can upload their own profile images" on storage.objects;
create policy "Users can upload their own profile images"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'profile-images'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and name ~ ('^' || (select auth.uid()::text) || '/(avatar|bike)-[0-9]+\.(webp|jpg)$')
  );

drop policy if exists "Users can update their own profile images" on storage.objects;
create policy "Users can update their own profile images"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'profile-images' and (storage.foldername(name))[1] = (select auth.uid()::text))
  with check (
    bucket_id = 'profile-images'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and name ~ ('^' || (select auth.uid()::text) || '/(avatar|bike)-[0-9]+\.(webp|jpg)$')
  );

drop policy if exists "Users can delete their own profile images" on storage.objects;
create policy "Users can delete their own profile images"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'profile-images' and (storage.foldername(name))[1] = (select auth.uid()::text));
