-- The number on a rider's card. It's text, so 07 and 7 are different numbers. Two riders can have the
-- same one.
-- Keep the format in sync with RACE_NUMBER_PATTERN in app/lib/profile.ts.
--
-- Apply this before deploying the code that reads it: the site selects this column by name.

alter table public.profiles add column if not exists race_number text;

alter table public.profiles drop constraint if exists profiles_race_number_format;
alter table public.profiles
  add constraint profiles_race_number_format check (race_number ~ '^[0-9]{1,3}$');

grant insert (race_number) on public.profiles to authenticated;
grant update (race_number) on public.profiles to authenticated;
