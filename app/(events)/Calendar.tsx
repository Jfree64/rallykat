'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useId, useRef, useState, useSyncExternalStore, type MouseEvent } from 'react'
import { pickNextRace, type Race } from './races'
import s from './Calendar.module.css'
import h from './Hero.module.css'

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })

/** "2026-12-21": the race's calendar date in New York. */
const dayKey = (race: Race) => race.dateTime!.slice(0, 10)
/** "2026-12" */
const monthKey = (race: Race) => race.dateTime!.slice(0, 7)

function monthLabel(month: string) {
  const [year, index] = month.split('-').map(Number)
  return monthFormat.format(Date.UTC(year, index - 1, 1))
}

// Weeks of a month as day numbers, Sunday first, with nulls outside the month.
function monthWeeks(month: string): (number | null)[][] {
  const [year, index] = month.split('-').map(Number)
  const offset = new Date(Date.UTC(year, index - 1, 1)).getUTCDay()
  const length = new Date(Date.UTC(year, index, 0)).getUTCDate()
  return Array.from({ length: Math.ceil((offset + length) / 7) }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => {
      const day = week * 7 + weekday - offset + 1
      return day >= 1 && day <= length ? day : null
    }),
  )
}

function newYorkToday(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const get = (type: string) => parts.find((part) => part.type === type)?.value
  return `${get('year')}-${get('month')}-${get('day')}`
}

const noSubscription = () => () => {}

// Null on the server: the static page can be older than the visit.
const useToday = () => useSyncExternalStore(noSubscription, newYorkToday, () => null)

function RaceTile({ race, onOpenFlyer }: { race: Race; onOpenFlyer: (race: Race) => void }) {
  if (race.flyer) {
    return (
      <button type="button" className={`${s.tile} ${s.flyer}`} onClick={() => onOpenFlyer(race)}>
        <Image src={race.flyer.url} alt={`${race.name} flyer`} fill sizes="(min-width: 1400px) 180px, 13vw" />
      </button>
    )
  }

  const content = (
    <>
      {race.emoji && (
        <span className={s.tileEmoji} aria-hidden="true">
          {race.emoji}
        </span>
      )}
      <span className={race.emoji ? s.tileName : `${s.tileName} ${s.tileNameOnly}`}>
        {race.masked ? 'Secret race' : race.name}
      </span>
    </>
  )
  return race.href ? (
    <Link href={race.href} prefetch={false} className={s.tile}>
      {content}
    </Link>
  ) : (
    <div className={s.tile}>{content}</div>
  )
}

interface Props {
  /** Every race with a date, sorted by start time. Must not be empty. */
  races: Race[]
  renderedAt: number
}

/** Month grid with each race's flyer on its day. Steps through the months that have races. */
export default function Calendar({ races, renderedAt }: Props) {
  const titleId = useId()
  const flyerTitleId = useId()
  const today = useToday()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [openRace, setOpenRace] = useState<Race | null>(null)
  // Starts on the next race's month, or the latest race's when nothing is scheduled.
  const [month, setMonth] = useState(() => monthKey(pickNextRace(races, renderedAt) ?? races.at(-1)!))

  const months = [...new Set(races.map(monthKey))]
  const previous = months.filter((m) => m < month).at(-1)
  const next = months.find((m) => m > month)

  const openFlyer = (race: Race) => {
    setOpenRace(race)
    dialogRef.current?.showModal()
  }

  // The content covers the whole dialog, so a click on the dialog itself is on the backdrop.
  const onDialogClick = (e: MouseEvent<HTMLDialogElement>) => {
    if (e.target === e.currentTarget) e.currentTarget.close()
  }

  return (
    <div className={s.calendar}>
      <div className={s.header}>
        {/* Not `disabled`, which would drop the keyboard's focus at the first and last month. */}
        <button
          type="button"
          className={s.step}
          aria-label={previous ? `Previous races, ${monthLabel(previous)}` : 'Previous races'}
          aria-disabled={!previous}
          onClick={() => previous && setMonth(previous)}
        >
          <svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">
            <path d="M8.5 1.5 3 6l5.5 4.5" />
          </svg>
        </button>
        <h3 id={titleId} className={s.title} aria-live="polite">
          {monthLabel(month)}
        </h3>
        <button
          type="button"
          className={s.step}
          aria-label={next ? `Next races, ${monthLabel(next)}` : 'Next races'}
          aria-disabled={!next}
          onClick={() => next && setMonth(next)}
        >
          <svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">
            <path d="M3.5 1.5 9 6l-5.5 4.5" />
          </svg>
        </button>
      </div>

      <table className={s.grid} aria-labelledby={titleId}>
        <thead>
          <tr>
            {WEEKDAYS.map((name) => (
              <th key={name} scope="col" abbr={name}>
                {name.slice(0, 3)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthWeeks(month).map((week, i) => (
            <tr key={i}>
              {week.map((day, weekday) => {
                if (day === null) return <td key={weekday} className={s.blank} />
                const date = `${month}-${String(day).padStart(2, '0')}`
                return (
                  <td key={weekday} className={s.day} aria-current={date === today ? 'date' : undefined}>
                    <span className={s.number}>{day}</span>
                    {races
                      .filter((race) => dayKey(race) === date)
                      .map((race) => (
                        <RaceTile key={race.id} race={race} onOpenFlyer={openFlyer} />
                      ))}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <dialog
        ref={dialogRef}
        className={s.dialog}
        aria-labelledby={flyerTitleId}
        onClick={onDialogClick}
        onClose={() => setOpenRace(null)}
      >
        <div className={s.dialogBody}>
          <button
            type="button"
            className={s.close}
            aria-label="Close"
            onClick={() => dialogRef.current?.close()}
          >
            <svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">
              <path d="M2 2l8 8M10 2l-8 8" />
            </svg>
          </button>
          {openRace?.flyer && (
            <>
              <Image
                className={s.dialogFlyer}
                src={openRace.flyer.url}
                alt=""
                width={openRace.flyer.width}
                height={openRace.flyer.height}
                sizes="(min-width: 30rem) 28rem, 92vw"
              />
              <div className={s.dialogText}>
                <div>
                  <h3 id={flyerTitleId} className={s.dialogTitle}>
                    {openRace.emoji ? `${openRace.emoji} ` : ''}
                    {openRace.name}
                  </h3>
                  <p className={s.dialogDate}>
                    <time dateTime={openRace.dateTime ?? undefined}>{openRace.dateLabel}</time>
                  </p>
                </div>
                {openRace.href && (
                  <Link href={openRace.href} prefetch={false} className={h.ctaPrimary}>
                    Race details
                  </Link>
                )}
              </div>
            </>
          )}
        </div>
      </dialog>
    </div>
  )
}
