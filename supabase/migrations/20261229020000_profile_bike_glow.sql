-- Underglow for the 3D bikes. No color means it's off.
--
-- Apply this before deploying the code that reads it: the site selects this column by name.

alter table public.profiles add column if not exists bike_glow_color text;

alter table public.profiles drop constraint if exists profiles_bike_glow_valid;
alter table public.profiles
  add constraint profiles_bike_glow_valid check (
    bike_glow_color is null or (bike_type is not null and bike_glow_color ~ '^#[0-9a-f]{6}$')
  );

grant insert (bike_glow_color) on public.profiles to authenticated;
grant update (bike_glow_color) on public.profiles to authenticated;
