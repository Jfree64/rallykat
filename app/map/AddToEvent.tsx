'use client'

import Link from 'next/link'
import { useEffect, useState, useTransition } from 'react'
import type { TrackPoint } from '../utils/gpxParser'
import { addCourseToEvent, getCourseEvents, type CourseEvents, type UploadResult } from './actions'
import s from './page.module.css'

// Same check as the nav: no session cookie means signed out. The server does the real check.
const AUTH_COOKIE = /(?:^|;\s*)sb-[^=]+-auth-token(?:\.\d+)?=/

const DATE = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

// Kept between courses, since this remounts for each one.
let cached: CourseEvents | null = null

type Props = {
  name: string
  points: TrackPoint[]
  /** The event this course came from, picked to begin with. */
  eventId?: string
}

/** Puts a course on an event. Only shows for accounts that are allowed to. */
export default function AddToEvent({ name, points, eventId }: Props) {
  const [data, setData] = useState(cached)
  const [picked, setPicked] = useState(eventId ?? '')
  const [result, setResult] = useState<UploadResult | null>(null)
  const [pending, startTransition] = useTransition()

  useEffect(() => {
    if (cached || !AUTH_COOKIE.test(document.cookie)) return
    let cancelled = false
    getCourseEvents().then(
      (loaded) => {
        if (loaded && 'events' in loaded) cached = loaded
        if (!cancelled) setData(loaded)
      },
      () => {}, // Offline: nothing to add to.
    )
    return () => {
      cancelled = true
    }
  }, [])

  if (!data) return null
  if ('error' in data) return <p className={s.error} role="alert">{data.error}</p>

  const event = data.events.find(({ id }) => id === picked)

  const submit = () => {
    if (!event) return
    setResult(null)
    startTransition(async () => {
      let saved: UploadResult
      try {
        saved = await addCourseToEvent({ eventId: event.id, name, points })
      } catch {
        saved = { ok: false, message: 'Unable to reach the server. Try again.' }
      }
      setResult(saved)
      if (!saved.ok) return
      cached = { events: data.events.map((e) => (e.id === event.id ? { ...e, hasMap: true } : e)) }
      setData(cached)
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
          {data.events.map(({ id, name: eventName, date, hasMap }) => (
            <option key={id} value={id}>
              {eventName}
              {date ? ` · ${DATE.format(new Date(date))}` : ''}
              {hasMap ? ' · has a map' : ''}
            </option>
          ))}
        </select>
      </div>
      {event?.hasMap && !result && <p className={s.hint}>This replaces the event’s current map.</p>}
      {result && (
        <p className={result.ok ? s.success : s.error} role={result.ok ? 'status' : 'alert'}>
          {result.message}{' '}
          {result.ok && result.href && <Link href={result.href}>View event</Link>}
        </p>
      )}
      <button type="button" className={s.primary} disabled={!event || pending} onClick={submit}>
        {pending ? 'Saving…' : event?.hasMap ? 'Replace map' : 'Add map'}
      </button>
    </div>
  )
}
