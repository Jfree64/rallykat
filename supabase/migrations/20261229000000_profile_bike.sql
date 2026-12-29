-- The 3D bike and gear ratio on rider profiles.
-- Keep the values in sync with app/lib/bike.ts.
--
-- Apply this before deploying the code that reads it: the site selects these columns by name.

alter table public.profiles
  add column if not exists bike_type text,
  add column if not exists bike_bars text,
  add column if not exists bike_wheels text,
  add column if not exists bike_frame_color text,
  add column if not exists bike_accent_color text,
  add column if not exists bike_rims_color text,
  add column if not exists gear_chainring smallint,
  add column if not exists gear_cog smallint;

alter table public.profiles
  drop constraint if exists profiles_bike_type_valid,
  drop constraint if exists profiles_bike_bars_valid,
  drop constraint if exists profiles_bike_wheels_valid,
  drop constraint if exists profiles_bike_colors_format,
  drop constraint if exists profiles_gear_valid;

alter table public.profiles
  add constraint profiles_bike_type_valid check (
    bike_type in ('road', 'track', 'mountain', 'commuter', 'bmx', 'cargo')
  ),
  -- Each kind of bike has its own options, and there are none without a bike.
  add constraint profiles_bike_bars_valid check (
    case bike_type
      when 'road' then bike_bars in ('drop', 'flat')
      when 'track' then bike_bars in ('drop', 'flat', 'riser', 'bullhorn')
      when 'mountain' then bike_bars in ('flat', 'riser')
      when 'commuter' then bike_bars in ('swept', 'flat', 'drop')
      when 'bmx' then bike_bars in ('bmx')
      when 'cargo' then bike_bars in ('swept', 'flat')
      else bike_bars is null
    end
  ),
  add constraint profiles_bike_wheels_valid check (
    case bike_type
      when 'road' then bike_wheels in ('spoked', 'deep', 'disc')
      when 'track' then bike_wheels in ('spoked', 'deep', 'mag', 'disc')
      when 'bmx' then bike_wheels in ('spoked', 'mag')
      when 'mountain' then bike_wheels in ('spoked')
      when 'commuter' then bike_wheels in ('spoked')
      when 'cargo' then bike_wheels in ('spoked')
      else bike_wheels is null
    end
  ),
  add constraint profiles_bike_colors_format check (
    bike_frame_color ~ '^#[0-9a-f]{6}$'
    and bike_accent_color ~ '^#[0-9a-f]{6}$'
    and bike_rims_color ~ '^#[0-9a-f]{6}$'
  ),
  -- Teeth on the chainring and cog: both or neither.
  add constraint profiles_gear_valid check (
    (gear_chainring is null) = (gear_cog is null)
    and gear_chainring between 18 and 70
    and gear_cog between 8 and 52
  );

grant insert (
  bike_type, bike_bars, bike_wheels, bike_frame_color, bike_accent_color, bike_rims_color,
  gear_chainring, gear_cog
) on public.profiles to authenticated;
grant update (
  bike_type, bike_bars, bike_wheels, bike_frame_color, bike_accent_color, bike_rims_color,
  gear_chainring, gear_cog
) on public.profiles to authenticated;
