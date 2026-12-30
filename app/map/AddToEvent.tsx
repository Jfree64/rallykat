'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { addCourseToEvent, type AddResult } from './actions'
import type { CourseEvent } from './data'
import s from './page.module.css'

const DATE = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

type Props = {
  courseId: string
  events: CourseEvent[]
  /** The event to start on. */
  eventId?: string
}

/** Makes this the course an event uses. */
export default function AddToEvent({ courseId, events, eventId }: Props) {
  const [picked, setPicked] = useState(eventId ?? '')
  const [result, setResult] = useState<AddResult | null>(null)
  const [pending, startTransition] = useTransition()

  const event = events.find(({ id }) => id === picked)
  const isAdded = event?.courseId === courseId

  const submit = () => {
    if (!event) return
    setResult(null)
    startTransition(async () => {
      try {
        setResult(await addCourseToEvent({ eventId: event.id, courseId }))
      } catch {
        setResult({ ok: false, message: 'Unable to reach the server. Try again.' })
      }
    })
  }

  return (
    <div className={s.addToEvent}>
      <div className={`${s.field} ${s.picker}`}>
        <label className={s.label} htmlFor="course-event">Add to event</label>
        <select
          id="course-event"
          className={`${s.input} ${s.select}`}
          value={event ? picked : ''}
          disabled={pending}
          onChange={(e) => {
            setPicked(e.target.value)
            setResult(null)
          }}
        >
          <option value="" disabled>Choose an event</option>
          {events.map(({ id, name, date, hasCourse, hasVote }) => (
            <option key={id} value={id}>
              {name}
              {date ? ` · ${DATE.format(new Date(date))}` : ''}
              {hasCourse ? ' · has a course' : hasVote ? ' · has a vote' : ''}
            </option>
          ))}
        </select>
      </div>
      {event && !result && (isAdded || event.hasCourse || event.hasVote) && (
        <p className={s.hint}>
          {isAdded
            ? 'This event uses this course.'
            : event.hasCourse
              ? 'This replaces the event’s current course.'
              : 'Riders get to vote on this event’s course. Adding one ends the vote.'}
        </p>
      )}
      {result && (
        <p className={result.ok ? s.success : s.error} role={result.ok ? 'status' : 'alert'}>
          {result.message}{' '}
          {result.ok && result.href && <Link href={result.href}>View event</Link>}
        </p>
      )}
      <button type="button" className={s.primary} disabled={!event || isAdded || pending} onClick={submit}>
        {pending ? 'Saving…' : event?.hasCourse && !isAdded ? 'Replace course' : 'Add course'}
      </button>
    </div>
  )
}
