'use server'

import { revalidatePath } from 'next/cache'
import type { SupabaseClient } from '@supabase/supabase-js'
import { votePhase, voteWinner, votingClosesAt, type VoteCounts, type VotePhase } from '../../lib/courseVote.ts'
import { client } from '../../lib/sanity'
import { patchWithDraft, sanityWriter } from '../../lib/sanityWriter'
import { createClient, getCurrentUser } from '../../lib/supabase/server'

export interface Tally {
  phase: VotePhase
  counts: VoteCounts
  /** The course the visitor voted for. */
  mine: string | null
  /** The race's course, once voting is over. Null then means a tie, or that nobody voted. */
  winner: string | null
}

export type VoteReply = ({ ok: true } & Tally) | { ok: false; signedOut?: boolean; message: string }

interface VoteRace {
  date: string | null
  hasCourse: boolean
  /** The shared course it uses. */
  courseId: string | null
  options: string[]
  optionCount: number
  votingCloses: string | null
}

const SANITY_ID = /^[A-Za-z0-9_-]{1,128}$/
const CLOSED = 'There’s no vote for this race right now.'
const TRY_AGAIN = 'Unable to load the votes. Refresh the page to try again.'

/** Straight from Sanity, not its CDN: a course may have been picked a second ago. */
async function getVoteRace(eventId: string): Promise<VoteRace | null> {
  return client.withConfig({ useCdn: false }).fetch<VoteRace | null>(
    `*[_type == "event" && _id == $eventId][0]{
      date,
      "hasCourse": defined(course) || defined(map.asset),
      "courseId": course._ref,
      "options": coalesce(courseOptions[]._ref, []),
      "optionCount": count(courseOptions),
      votingCloses
    }`,
    { eventId },
    { cache: 'no-store' },
  )
}

async function countVotes(supabase: SupabaseClient, eventId: string, race: VoteRace) {
  const closesAt = votingClosesAt(race)
  const { data, error } = await supabase.rpc('course_vote_tally', {
    p_event_id: eventId,
    p_before: closesAt === null ? null : new Date(closesAt).toISOString(),
  })
  if (error) throw new Error(`Failed to count votes: ${error.message}`)
  // A course can be taken off the list after someone voted for it.
  const rows = (data as { course_id: string; votes: number; mine: boolean }[]).filter((row) =>
    race.options.includes(row.course_id),
  )
  return {
    counts: Object.fromEntries(rows.map((row) => [row.course_id, row.votes])) as VoteCounts,
    mine: rows.find((row) => row.mine)?.course_id ?? null,
  }
}

/** Makes the winner the race's course. Never replaces one that's already there. */
async function saveWinner(eventId: string, courseId: string): Promise<void> {
  const writer = sanityWriter()
  if (!writer) return // Such as on a deploy preview. The page still says who won.
  try {
    await patchWithDraft(writer, eventId, { setIfMissing: { course: { _type: 'reference', _ref: courseId } } })
    revalidatePath('/')
    revalidatePath('/events/[event]', 'page')
  } catch (error) {
    console.error('Error saving the course riders voted for:', error) // The next visit tries again.
  }
}

async function getTally(supabase: SupabaseClient, eventId: string, race: VoteRace, phase: VotePhase): Promise<Tally> {
  const { counts, mine } = await countVotes(supabase, eventId, race)
  if (phase === 'open') return { phase, counts, mine, winner: null }
  if (race.hasCourse) return { phase, counts, mine, winner: race.courseId }
  const winner = voteWinner(race.options, counts)
  if (winner) await saveWinner(eventId, winner)
  return { phase, counts, mine, winner }
}

/** The votes so far. The first visit after voting closes also puts the winner on the race. */
export async function getVotes(eventId: string): Promise<VoteReply> {
  try {
    const supabase = SANITY_ID.test(eventId) ? await createClient() : null
    if (!supabase) return { ok: false, message: CLOSED }
    const race = await getVoteRace(eventId)
    const phase = race && votePhase(race, Date.now())
    if (!phase) return { ok: false, message: CLOSED }
    return { ok: true, ...(await getTally(supabase, eventId, race, phase)) }
  } catch (error) {
    console.error('Error loading course votes:', error)
    return { ok: false, message: TRY_AGAIN }
  }
}

/** Votes for a course, or moves the vote to it. */
export async function castVote(eventId: string, courseId: string): Promise<VoteReply> {
  try {
    if (!SANITY_ID.test(eventId) || !SANITY_ID.test(courseId)) return { ok: false, message: CLOSED }
    const auth = await getCurrentUser()
    if (!auth) return { ok: false, signedOut: true, message: 'Sign in to vote.' }
    const race = await getVoteRace(eventId)
    const phase = race && votePhase(race, Date.now())
    if (!phase) return { ok: false, message: CLOSED }
    if (phase === 'open') {
      if (!race.options.includes(courseId)) {
        return { ok: false, message: 'That course isn’t up for a vote any more. Refresh the page.' }
      }
      const { error } = await auth.supabase.rpc('cast_course_vote', { p_event_id: eventId, p_course_id: courseId })
      if (error) throw new Error(`Failed to save a vote: ${error.message}`)
    }
    // Too late is an answer too: it comes back with the result.
    return { ok: true, ...(await getTally(auth.supabase, eventId, race, phase)) }
  } catch (error) {
    console.error('Error saving a course vote:', error)
    return { ok: false, message: 'Unable to save your vote. Try again.' }
  }
}
