-- Riders vote for the course of a coming race.
--
-- The races, the courses to pick from and the closing time are in Sanity, so the database can't
-- check them. The site does before it saves a vote, and counting skips votes for anything else and
-- votes cast after closing. See app/lib/courseVote.ts.

create table if not exists public.course_votes (
  -- Sanity `event` and `course` document _ids.
  event_id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  course_id text not null,
  voted_at timestamptz not null default now(),

  -- One vote per rider per race.
  primary key (event_id, user_id),
  constraint course_votes_event_id_format check (event_id ~ '^[A-Za-z0-9_-]{1,128}$'),
  constraint course_votes_course_id_format check (course_id ~ '^[A-Za-z0-9_-]{1,128}$')
);

comment on table public.course_votes is 'One course vote per rider per race.';

create index if not exists course_votes_user_id_idx on public.course_votes (user_id);

-- Nobody reads or writes the table itself: who voted for what stays private, and voted_at can't
-- be made up. The two functions below are the only way in.
alter table public.course_votes enable row level security;
revoke all on public.course_votes from anon, authenticated;

-- Votes as whoever is signed in. Voting again moves the vote.
create or replace function public.cast_course_vote(p_event_id text, p_course_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to vote' using errcode = '42501';
  end if;
  insert into public.course_votes (event_id, user_id, course_id)
  values (p_event_id, auth.uid(), p_course_id)
  on conflict (event_id, user_id) do update
    set course_id = excluded.course_id, voted_at = now()
    -- The same pick again keeps its time, so a repeat after closing doesn't lose the vote.
    where public.course_votes.course_id <> excluded.course_id;
end;
$$;

-- Votes per course, and which one is the caller's. Without p_before, every vote counts.
create or replace function public.course_vote_tally(p_event_id text, p_before timestamptz default null)
returns table (course_id text, votes integer, mine boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select v.course_id, count(*)::integer, coalesce(bool_or(v.user_id = auth.uid()), false)
  from public.course_votes v
  where v.event_id = p_event_id and (p_before is null or v.voted_at < p_before)
  group by v.course_id;
$$;

revoke all on function public.cast_course_vote(text, text) from public, anon;
revoke all on function public.course_vote_tally(text, timestamptz) from public;
grant execute on function public.cast_course_vote(text, text) to authenticated;
grant execute on function public.course_vote_tally(text, timestamptz) to anon, authenticated;
