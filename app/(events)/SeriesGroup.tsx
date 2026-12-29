'use client'

import { useId, useState, type ReactNode } from 'react'
import type { Race } from './races'
import s from './page.module.css'

interface Props {
  name: string
  /** A [data-ink] from globals.css. */
  ink: string
  races: Race[]
  defaultCollapsed: boolean
  children: ReactNode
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

/** Collapsible series section; rows are server-rendered and passed in as children. */
export default function SeriesGroup({ name, ink, races, defaultCollapsed, children }: Props) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed)
  const panelId = useId()
  const dates = dateRange(races)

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
          <span className={s.seriesName}>{name}</span>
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
      <div id={panelId} className={s.seriesPanel} hidden={collapsed}>
        {children}
      </div>
    </div>
  )
}
