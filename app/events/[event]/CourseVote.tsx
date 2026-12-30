'use client'

import Link from 'next/link'
import { useEffect, useState, useTransition } from 'react'
import useNow from '../../(events)/useNow'
import Fit from '../../components/acid/Fit'
import CoursePlan from '../../components/CourseMap/CoursePlan'
import type { CourseShape } from '../../lib/courseShape'
import { hasSessionCookie } from '../../lib/supabase/sessionCookie'
import { castVote, getVotes, type Tally } from './vote'
import s from './CourseVote.module.css'

export interface Candidate {
  id: string
  name: string
  shape: CourseShape | null
  /** "731 ft", "Flowy", "Hard". Only what's known. */
  facts: string[]
}

type Props = {
  eventId: string
  /** The race's page, to come back to after signing in. */
  href: string
  candidates: Candidate[]
  /** The race's course, if it has one already. */
  courseId: string | null
  isOver: boolean
  closesAt: number | null
  /** "Wed, Jan 13 at 8 PM" */
  closesLabel: string | null
}

const votes = (count: number) => `${count} ${count === 1 ? 'vote' : 'votes'}`

/** Riders pick the race's course. Shows the result once voting is over. */
export default function CourseVote({ eventId, href, candidates, courseId, isOver, closesAt, closesLabel }: Props) {
  const now = useNow()
  const due = closesAt !== null && now !== null && now >= closesAt
  const [tally, setTally] = useState<Tally | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [signedOut, setSignedOut] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  useEffect(() => setSignedOut(!hasSessionCookie()), [])

  // Again when voting closes, to see who won.
  useEffect(() => {
    let cancelled = false
    getVotes(eventId).then(
      (reply) => {
        if (cancelled) return
        if (reply.ok) setTally(reply)
        else setError(reply.message)
      },
      () => {
        if (!cancelled) setError('Unable to load the votes. Refresh the page to try again.')
      },
    )
    return () => {
      cancelled = true
    }
  }, [eventId, due])

  const vote = (id: string) => {
    if (pending || id === tally?.mine) return
    setError(null)
    setPicked(id)
    startTransition(async () => {
      try {
        const reply = await castVote(eventId, id)
        if (reply.ok) setTally(reply)
        else {
          setError(reply.message)
          if (reply.signedOut) setSignedOut(true)
        }
      } catch {
        setError('Unable to reach the server. Try again.')
      }
    })
  }

  const over = isOver || tally?.phase === 'closed'
  const winnerId = over ? (tally?.winner ?? courseId) : null
  const chosenId = over ? winnerId : pending ? picked : (tally?.mine ?? null)
  const chosen = candidates.find(({ id }) => id === chosenId)
  const total = Object.values(tally?.counts ?? {}).reduce((sum, count) => sum + count, 0)
  const login = `/login?next=${encodeURIComponent(`${href}#vote`)}`

  let title = 'Vote for the course'
  let hint = `One vote per rider.${closesLabel ? ` Voting closes ${closesLabel}.` : ''}`
  if (over && chosen) {
    title = `The course is ${chosen.name}`
    hint = tally ? `Voting is over, with ${votes(total)}.` : 'Voting is over.'
  } else if (over && tally) {
    title = total ? 'It’s a tie' : 'Nobody voted'
    hint = 'The organizers will pick the course.'
  } else if (over) {
    title = 'Voting is over'
    hint = 'Counting the votes…'
  } else if (chosen && !pending) {
    hint = `You voted for ${chosen.name}. You can change it${closesLabel ? ` until ${closesLabel}` : ''}.`
  }

  return (
    <section id="vote" className={s.vote} aria-labelledby="vote-title">
      <div className={s.head}>
        <h2 id="vote-title" className={s.title}>
          {title}
        </h2>
        <p className={s.hint} role="status">
          {!over && signedOut && (
            <>
              <Link href={login} prefetch={false}>
                Sign in to vote
              </Link>
              .{' '}
            </>
          )}
          {hint}
        </p>
      </div>
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      <ul className={s.list} data-count={candidates.length} role="list">
        {candidates.map(({ id, name, shape, facts }) => {
          const count = tally?.counts[id] ?? 0
          const isChosen = id === chosenId
          const card = (
            <>
              <span className={s.plan}>{shape && <CoursePlan shape={shape} />}</span>
              <span className={s.about}>
                <Fit className={s.name} wide={5.6} narrow={7}>
                  {name}
                </Fit>
                <span className={s.facts}>{facts.join(', ')}</span>
              </span>
              <span className={s.count}>
                {/* Holds its place until the votes load. */}
                <span>{tally ? votes(count) : '\u00a0'}</span>
                {isChosen && <span>{over ? 'Winner' : pending ? 'Saving…' : 'Your vote'}</span>}
              </span>
              <span className={s.bar} aria-hidden="true">
                <span style={{ width: `${total ? (count / total) * 100 : 0}%` }} />
              </span>
            </>
          )
          return (
            <li key={id}>
              {over ? (
                <div className={s.card} data-chosen={isChosen || undefined}>
                  {card}
                </div>
              ) : signedOut ? (
                <Link href={login} prefetch={false} className={s.card}>
                  {card}
                </Link>
              ) : (
                <button
                  type="button"
                  className={s.card}
                  data-chosen={isChosen || undefined}
                  aria-pressed={isChosen}
                  aria-disabled={pending}
                  onClick={() => vote(id)}
                >
                  {card}
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
