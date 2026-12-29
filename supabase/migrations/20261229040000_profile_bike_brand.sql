-- The bike's brand gets its own column. bike_name is now just the model, but riders who filled it in
-- before this may have both in there. It still reads right, since the brand goes in front.
--
-- Apply this before deploying the code that reads it: the site selects this column by name.

alter table public.profiles add column if not exists bike_brand text;

alter table public.profiles drop constraint if exists profiles_bike_brand_length;
alter table public.profiles
  add constraint profiles_bike_brand_length check (char_length(bike_brand) <= 40);

grant insert (bike_brand) on public.profiles to authenticated;
grant update (bike_brand) on public.profiles to authenticated;
