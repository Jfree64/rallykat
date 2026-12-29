-- Hardware finish for every 3D bike, plus separate fork and bar colors for BMXes.
-- Keep the values in sync with app/lib/bike.ts.
--
-- Apply this before deploying the code that reads it: the site selects these columns by name.

alter table public.profiles
  add column if not exists bike_hardware text,
  add column if not exists bike_fork_color text,
  add column if not exists bike_bars_color text;

alter table public.profiles
  drop constraint if exists profiles_bike_hardware_valid,
  drop constraint if exists profiles_bike_bmx_colors_valid;

alter table public.profiles
  add constraint profiles_bike_hardware_valid check (
    bike_hardware is null or (bike_type is not null and bike_hardware in ('silver', 'black'))
  ),
  -- On other bikes the fork matches the frame and the bars match the hardware.
  add constraint profiles_bike_bmx_colors_valid check (
    (bike_fork_color is null and bike_bars_color is null)
    or (
      coalesce(bike_type, '') = 'bmx'
      and coalesce(bike_fork_color, '#000000') ~ '^#[0-9a-f]{6}$'
      and coalesce(bike_bars_color, '#000000') ~ '^#[0-9a-f]{6}$'
    )
  );

grant insert (bike_hardware, bike_fork_color, bike_bars_color) on public.profiles to authenticated;
grant update (bike_hardware, bike_fork_color, bike_bars_color) on public.profiles to authenticated;
