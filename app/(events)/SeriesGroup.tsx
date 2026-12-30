'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useId, useState, type CSSProperties } from 'react'
import CourseMark from '../components/acid/CourseMark'
import Fit from '../components/acid/Fit'
import { measure } from '../components/acid/fitText'
import LiquidPattern from '../components/acid/LiquidPattern'
import type { CourseShape } from '../lib/courseShape'
import Countdown from './Countdown'
import RaceName from './RaceName'
import { isPast, type Race, type SeriesGroup as Group } from './races'
import s from './page.module.css'

const COLUMNS = { min: 3, tablet: 4, max: 7 }

interface CardProps {
  race: Race
  course: CourseShape | null
  renderedAt: number
  /** How many share its row. */
  columns: number
  /** Has a row to itself on phones. */
  lead: boolean
}

const share = (columns: number) => `${Math.ceil(100 / columns)}vw`

function RaceCard({ race, course, renderedAt, columns, lead }: CardProps) {
  const sizes = [
    `(min-width: 62rem) ${share(columns)}`,
    `(min-width: 40rem) ${share(Math.min(COLUMNS.tablet, columns))}`,
    share(lead ? 1 : 2),
  ].join(', ')
  const content = (
    <>
      <span className={s.poster}>
        {race.flyer ? (
          <Image
            src={race.flyer.url}
            alt=""
            fill
            sizes={sizes}
          />
        ) : (
          <span className={s.drawn} aria-hidden="true">
            {course && !race.masked ? (
              <CourseMark course={course} seed={race.id} />
            ) : (
              <LiquidPattern seed={race.id} className={s.pattern} />
            )}
            <span className={s.drawnName}>
              <Fit wide={5.6} narrow={5.6}>
                {race.masked ? '?' : race.name.replace(/^-/, '')}
              </Fit>
            </span>
          </span>
        )}
      </span>
      <span className={s.caption}>
        <span className={s.raceDate}>
          {race.dateTime ? <time dateTime={race.dateTime}>{race.dateLabel}</time> : race.dateLabel}
        </span>
        <span className={s.raceName}>
          <RaceName race={race} showEmoji={!race.flyer} />
        </span>
        {race.startsAt !== null && !isPast(race, renderedAt) && (
          <span className={s.raceTime}>
            <Countdown target={race.startsAt} />
          </span>
        )}
      </span>
    </>
  )

  return (
    <li className={lead ? s.lead : undefined}>
      {race.href ? (
        // No prefetch: dozens of cards shouldn't compete with the hero for bandwidth.
        <Link href={race.href} prefetch={false} className={s.race}>
          {content}
        </Link>
      ) : (
        <div className={s.race}>{content}</div>
      )}
    </li>
  )
}

const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })

/** "Apr – Jun 2026", "Nov 2025 – Jan 2026" or "Dec 2026" */
function dateRange(races: Race[]): string | null {
  const dates = races.flatMap((race) => (race.dateTime ? [race.dateTime.slice(0, 10)] : [])).sort()
  if (dates.length === 0) return null
  const [first, last] = [dates[0], dates[dates.length - 1]].map((date) => monthFormat.format(new Date(`${date}T00:00:00Z`)))
  if (first === last) return first
  const [firstMonth, firstYear] = first.split(' ')
  return firstYear === last.split(' ')[1] ? `${firstMonth} – ${last}` : `${first} – ${last}`
}

export interface Series extends Group {
  /** A [data-ink] from globals.css. */
  ink: string
  defaultCollapsed: boolean
}

interface Props {
  series: Series
  /** By race ID. */
  courses: Record<string, CourseShape | null>
  /** Server render time, so hydration matches. */
  renderedAt: number
}

/** Collapsible series section with its races. */
export default function SeriesGroup({ series, courses, renderedAt }: Props) {
  const { key, name, ink, races } = series
  const [collapsed, setCollapsed] = useState(series.defaultCollapsed)
  const panelId = useId()
  const dates = dateRange(races)
  const columns = Math.min(COLUMNS.max, Math.max(COLUMNS.min, races.length))
  const spare = columns - races.length

  return (
    <div className={s.series} data-ink={ink}>
      <h3 className={s.seriesHeading}>
        <button
          type="button"
          className={s.seriesToggle}
          aria-expanded={!collapsed}
          aria-controls={panelId}
          onClick={() => setCollapsed((value) => !value)}
        >
          <span className={s.seriesName} style={{ '--start': measure(name).start } as CSSProperties}>
            {name}
          </span>
          <span className={s.seriesMeta}>
            <span>
              {races.length} {races.length === 1 ? 'race' : 'races'}
            </span>
            {dates && <span>{dates}</span>}
          </span>
          <svg className={s.plus} viewBox="0 0 30 30" aria-hidden="true" focusable="false">
            <path d="M0 11h30v8H0z" />
            <path className={s.plusStem} d="M11 0h8v30h-8z" />
          </svg>
        </button>
      </h3>
      <div id={panelId} hidden={collapsed}>
        <ul
          className={s.races}
          style={{ '--columns': columns, '--tablet-columns': Math.min(COLUMNS.tablet, columns) } as CSSProperties}
          role="list"
        >
          {races.map((race, i) => (
            <RaceCard
              key={race.id}
              race={race}
              course={courses[race.id] ?? null}
              renderedAt={renderedAt}
              columns={columns}
              lead={i === 0 && races.length % 2 === 1}
            />
          ))}
          {spare > 0 && (
            <li className={s.spare} style={{ '--spare': spare } as CSSProperties} aria-hidden="true">
              <LiquidPattern seed={key} width={300 * spare} height={400} stripes={8 + spare * 2} className={s.pattern} />
            </li>
          )}
        </ul>
      </div>
    </div>
  )
}
