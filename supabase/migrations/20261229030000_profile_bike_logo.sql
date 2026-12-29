-- A logo for the 3D bike's downtube. It's a tiny PNG (96x16 at most) kept right here as a data: URL,
-- so there's no file to store or clean up. Keep the length in sync with LOGO_LIMITS in app/lib/bike.ts.
--
-- Apply this before deploying the code that reads it: the site selects this column by name.

alter table public.profiles add column if not exists bike_logo text;

alter table public.profiles drop constraint if exists profiles_bike_logo_valid;
alter table public.profiles
  add constraint profiles_bike_logo_valid check (
    bike_logo is null
    or (
      bike_type is not null
      and char_length(bike_logo) <= 4096
      and bike_logo ~ '^data:image/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$'
    )
  );

grant insert (bike_logo) on public.profiles to authenticated;
grant update (bike_logo) on public.profiles to authenticated;
