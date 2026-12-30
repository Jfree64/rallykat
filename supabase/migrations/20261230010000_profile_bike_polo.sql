-- Polo bikes.
-- Keep the values in sync with app/lib/bike.ts.
--
-- Apply this before deploying the code that offers them, or saving a polo bike fails.

alter table public.profiles
  drop constraint if exists profiles_bike_type_valid,
  drop constraint if exists profiles_bike_bars_valid,
  drop constraint if exists profiles_bike_wheels_valid;

alter table public.profiles
  add constraint profiles_bike_type_valid check (
    bike_type in ('road', 'track', 'mountain', 'commuter', 'bmx', 'polo', 'cargo')
  ),
  -- Each kind of bike has its own options, and there are none without a bike.
  add constraint profiles_bike_bars_valid check (
    case bike_type
      when 'road' then bike_bars in ('drop', 'flat')
      when 'track' then bike_bars in ('drop', 'flat', 'riser', 'bullhorn')
      when 'mountain' then bike_bars in ('flat', 'riser')
      when 'commuter' then bike_bars in ('swept', 'flat', 'drop')
      when 'bmx' then bike_bars in ('bmx')
      when 'polo' then bike_bars in ('flat', 'riser')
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
      when 'polo' then bike_wheels in ('spoked')
      when 'cargo' then bike_wheels in ('spoked')
      else bike_wheels is null
    end
  );
