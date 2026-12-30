import { LIVE_WINDOW_MS, eventStartsAt, isMoreThanWeekAway } from '../(events)/races.ts'

// The rules for voting on a race's course. The courses to pick from are on the event in Sanity, and
// the votes are in Supabase (see supabase/migrations/*_course_votes.sql).

const DAY_MS = 24 * 60 * 60 * 1000

/** What a race says about its vote. */
export interface VoteEvent {
  date?: string | null
  /** It has a course, picked by an organizer or by a vote that's over. */
  hasCourse?: boolean | null
  /** How many courses there are to pick from. */
  optionCount?: number | null
  /** ISO time, if it isn't the usual one. */
  votingCloses?: string | null
}

export type VotePhase = 'open' | 'closed'

/** 8 PM the night before the race, unless the event says otherwise. Null means when a course is picked. */
export function votingClosesAt({ date, votingCloses }: VoteEvent): number | null {
  const startsAt = eventStartsAt(date ?? undefined)
  const chosen = votingCloses ? Date.parse(votingCloses) : NaN
  if (Number.isFinite(chosen)) return startsAt === null ? chosen : Math.min(chosen, startsAt)
  return startsAt === null ? null : startsAt - DAY_MS
}

/**
 * Null when there's nothing to show: no vote, a race that's over, or one that's still secret,
 * since the courses would give it away.
 */
export function votePhase(event: VoteEvent, now: number): VotePhase | null {
  if ((event.optionCount ?? 0) < 2) return null
  const startsAt = eventStartsAt(event.date ?? undefined)
  if (startsAt !== null && (isMoreThanWeekAway(startsAt, now) || now >= startsAt + LIVE_WINDOW_MS)) return null
  const closesAt = votingClosesAt(event)
  return event.hasCourse || (closesAt !== null && now >= closesAt) ? 'closed' : 'open'
}

/** Votes by course id. */
export type VoteCounts = Record<string, number>

/** The course with the most votes. Null for a tie, or when nobody voted: an organizer picks then. */
export function voteWinner(options: string[], counts: VoteCounts): string | null {
  const most = Math.max(0, ...options.map((id) => counts[id] ?? 0))
  const first = options.filter((id) => (counts[id] ?? 0) === most)
  return most > 0 && first.length === 1 ? first[0] : null
}
