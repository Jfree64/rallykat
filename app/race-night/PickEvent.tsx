'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { eventStartsAt, formatEventDate } from '../(events)/races'
import type { Bootstrap, EventOption } from '../api/race-night/bootstrap/route'
import { createNight, isFinished } from '../lib/raceNight/night'
import type { RaceState, Failure } from '../lib/raceNight/server/store'
import s from './app.module.css'
import {
  cachedRoster, cacheRoster, deleteNight, deviceId, loadNight, newSyncMeta, savedNights, type StoredNight,
} from './storage'
import { Confirm, Sheet } from './ui'
import { adoptOnline } from './useRaceNight'

const DAY_MS = 24 * 60 * 60 * 1000
/** Races this close to now are listed first. */
const NEAR_MS = 1.5 * DAY_MS
const OPEN_MS = 8000

type Question =
  | { kind: 'online'; event: EventOption; online: NonNullable<RaceState['online']> }
  | { kind: 'foreign'; event: EventOption; heats: NonNullable<RaceState['foreignHeats']> }

function describeNight({ night }: StoredNight): string {
  if (night.phase !== 'racing') return `${night.riders.length} registered`
  if (isFinished(night)) return 'All heats done'
  return `${night.heats.filter((h) => h.result).length} of ${night.heats.length} heats done`
}

const newEventNight = (event: EventOption): StoredNight => ({
  night: createNight(
    event.id,
    { id: event.id, name: event.name, date: event.date, emoji: event.emoji, slug: event.slug, series: event.series, typedTotals: event.typedTotals },
    Date.now(),
    event.rules,
  ),
  sync: newSyncMeta(),
})

export default function PickEvent({ onOpen }: { onOpen: (stored: StoredNight) => void }) {
  const [data, setData] = useState<Bootstrap | null>(cachedRoster)
  const [problem, setProblem] = useState<string | null>(null)
  const [nights, setNights] = useState(savedNights)
  const [opening, setOpening] = useState<string | null>(null)
  const [question, setQuestion] = useState<Question | null>(null)
  const [removing, setRemoving] = useState<StoredNight | null>(null)
  const [now] = useState(() => Date.now())

  const refresh = useCallback(async () => {
    setProblem(null)
    try {
      const response = await fetch('/api/race-night/bootstrap', { signal: AbortSignal.timeout(15_000) })
      const body = await response.json()
      if (!body.ok) return setProblem(body.message)
      cacheRoster(body)
      setData(body)
    } catch {
      setProblem('No connection. Showing the last list saved on this phone.')
    }
  }, [])

  useEffect(() => void refresh(), [refresh])

  const open = async (event: EventOption) => {
    const local = loadNight(event.id)
    if (local) return onOpen(local)
    if (!data?.canSave) return onOpen(newEventNight(event))
    setOpening(event.id)
    try {
      const response = await fetch(`/api/race-night/race?event=${encodeURIComponent(event.id)}`, {
        signal: AbortSignal.timeout(OPEN_MS),
      })
      const state = (await response.json()) as RaceState | Failure
      if (!state.ok) return setProblem(state.message)
      if (state.online?.night) return setQuestion({ kind: 'online', event, online: state.online })
      if (state.foreignHeats) return setQuestion({ kind: 'foreign', event, heats: state.foreignHeats })
      onOpen(newEventNight(event))
    } catch {
      // No signal shouldn't stop registration. The first save checks all of this again.
      onOpen(newEventNight(event))
    } finally {
      setOpening(null)
    }
  }

  const events = data?.events ?? []
  const startOf = (event: EventOption) => eventStartsAt(event.date ?? undefined) ?? 0
  const near = events
    .filter((e) => Math.abs(startOf(e) - now) < NEAR_MS)
    .sort((a, b) => Math.abs(startOf(a) - now) - Math.abs(startOf(b) - now))
  const upcoming = events.filter((e) => startOf(e) >= now + NEAR_MS).reverse()
  const past = events.filter((e) => startOf(e) <= now - NEAR_MS)

  const row = (event: EventOption) => (
    <li key={event.id}>
      <button type="button" className={s.row} disabled={opening !== null} onClick={() => void open(event)}>
        <span className={s.emoji} aria-hidden="true">
          {event.emoji || '🏁'}
        </span>
        <span className={s.riderText}>
          <span className={s.riderMain}>{event.name}</span>
          <span className={s.riderSub}>
            {[formatEventDate(event.date ?? undefined), event.series, event.decided ? `${event.decided} result${event.decided === 1 ? '' : 's'} online` : null]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </span>
        <span className={s.rowAction}>{opening === event.id ? 'Opening…' : 'Open'}</span>
      </button>
    </li>
  )

  return (
    <>
      <header className={s.header}>
        <h1 className={s.title}>Race night</h1>
        <Link href="/" className={s.headerLink}>
          Exit
        </Link>
      </header>

      <div className={s.content}>
        {problem && (
          <div className={s.warning} role="alert">
            <p>{problem}</p>
            <button type="button" className={s.button} onClick={() => void refresh()}>
              Try again
            </button>
          </div>
        )}
        {data && !data.canSave && (
          <p className={s.warning}>
            Results can’t be saved online yet, because SANITY_API_WRITE_TOKEN isn’t set in Netlify. Races still run and
            stay on this phone.
          </p>
        )}

        {nights.length > 0 && (
          <section aria-labelledby="on-phone">
            <h2 id="on-phone" className={s.label}>
              On this phone
            </h2>
            <ul className={s.list}>
              {nights.map((stored) => {
                const { night, sync } = stored
                const safe = !night.event || sync.savedVersion >= sync.wantedVersion
                return (
                  <li key={night.id} className={s.splitRow}>
                    <button type="button" className={s.row} onClick={() => onOpen(stored)}>
                      <span className={s.emoji} aria-hidden="true">
                        {night.event ? night.event.emoji || '🏁' : '🧪'}
                      </span>
                      <span className={s.riderText}>
                        <span className={s.riderMain}>{night.event?.name ?? 'Practice night'}</span>
                        <span className={s.riderSub}>
                          {describeNight(stored)}
                          {!safe && ' · not saved online yet'}
                        </span>
                      </span>
                      <span className={s.rowAction}>Continue</span>
                    </button>
                    <button type="button" className={s.sideButton} onClick={() => setRemoving(stored)}>
                      Remove<span className={s.srOnly}> {night.event?.name ?? 'practice night'}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        <section aria-labelledby="tonight">
          <h2 id="tonight" className={s.label}>
            Tonight
          </h2>
          {near.length ? (
            <ul className={s.list}>{near.map(row)}</ul>
          ) : (
            <p className={s.muted}>{data ? 'No race is dated today. Pick one below.' : problem ? 'No events yet.' : 'Loading events…'}</p>
          )}
        </section>

        {upcoming.length > 0 && (
          <details className={s.details}>
            <summary>Upcoming ({upcoming.length})</summary>
            <p className={s.muted}>Names here are still secret on the public site until a week before.</p>
            <ul className={s.list}>{upcoming.map(row)}</ul>
          </details>
        )}
        {past.length > 0 && (
          <details className={s.details}>
            <summary>Past ({past.length})</summary>
            <ul className={s.list}>{past.map(row)}</ul>
          </details>
        )}

        <section aria-labelledby="practice">
          <h2 id="practice" className={s.label}>
            Try it out
          </h2>
          <button
            type="button"
            className={s.button}
            onClick={() => onOpen({ night: createNight(`practice-${crypto.randomUUID()}`, null, Date.now()), sync: newSyncMeta() })}
          >
            Start a practice night
          </button>
          <p className={s.muted}>Everything works, and nothing ever leaves this phone.</p>
        </section>
      </div>

      {question?.kind === 'online' && question.online.night && (
        <Sheet title="This race is already underway" onClose={() => setQuestion(null)}>
          <p>
            {question.online.deviceId === deviceId() ? 'This phone' : 'Another phone'} last saved it at{' '}
            {new Date(question.online.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}:{' '}
            {describeNight({ night: question.online.night, sync: newSyncMeta() })}.
          </p>
          <p className={s.muted}>If you continue here, the other phone has to stop.</p>
          <button
            type="button"
            className={s.primary}
            onClick={() => onOpen(adoptOnline(question.online.night!, question.online))}
          >
            Continue on this phone
          </button>
        </Sheet>
      )}
      {question?.kind === 'foreign' && (
        <Sheet title="This event already has heats" onClose={() => setQuestion(null)}>
          <p>
            {question.event.name} has heats online that weren’t entered in this app
            {question.heats.decided ? `, ${question.heats.decided} of them with a winner` : ''}. Starting the race here
            replaces them all.
          </p>
          <button
            type="button"
            className={s.danger}
            onClick={() => {
              const stored = newEventNight(question.event)
              onOpen({ ...stored, sync: { ...stored.sync, replaceHeats: question.heats.fingerprint } })
            }}
          >
            Set up here and replace them
          </button>
        </Sheet>
      )}
      {removing && (
        <Confirm
          title={`Remove ${removing.night.event?.name ?? 'this practice night'} from this phone?`}
          action="Remove from this phone"
          onClose={() => setRemoving(null)}
          onConfirm={() => {
            deleteNight(removing.night.id)
            setNights(savedNights())
          }}
        >
          <p>
            {!removing.night.event
              ? 'It was never saved anywhere else, so it’s gone for good.'
              : removing.sync.savedVersion >= removing.sync.wantedVersion
                ? 'It’s saved online. Results on the site stay as they are.'
                : 'Some of it isn’t saved online yet. That part will be lost for good.'}
          </p>
        </Confirm>
      )}
    </>
  )
}
