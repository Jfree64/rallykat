'use client'

import { useSyncExternalStore } from 'react'
import type { CourseShape } from '../lib/courseShape'
import Calendar from './Calendar'
import SeriesGroup, { type Series } from './SeriesGroup'
import type { Race } from './races'
import s from './EventsView.module.css'

type View = 'list' | 'calendar'

const STORAGE_KEY = 'events-view'
const VIEWS: { id: View; label: string }[] = [
  { id: 'list', label: 'List' },
  { id: 'calendar', label: 'Calendar' },
]

// Remembered so coming back from a race page doesn't reset the view.
let current: View | null = null
const listeners = new Set<() => void>()

function getView(): View {
  if (current === null) {
    try {
      current = localStorage.getItem(STORAGE_KEY) === 'calendar' ? 'calendar' : 'list'
    } catch {
      current = 'list' // Storage is blocked.
    }
  }
  return current
}

function setView(view: View) {
  current = view
  try {
    localStorage.setItem(STORAGE_KEY, view)
  } catch {
    // Still switches, just isn't remembered.
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

interface Props {
  series: Series[]
  /** By race ID, for the ones without a flyer. */
  courses: Record<string, CourseShape | null>
  /** Races with a date, sorted. Without any there's no calendar. */
  dated: Race[]
  /** Server render time. */
  renderedAt: number
}

/** The events section, as a list of series or a calendar. */
export default function EventsView({ series, courses, dated, renderedAt }: Props) {
  const view = useSyncExternalStore<View>(subscribe, getView, () => 'list')
  const list = series.map((group) => (
    <SeriesGroup key={group.key} series={group} courses={courses} renderedAt={renderedAt} />
  ))
  if (dated.length === 0) return <>{list}</>

  return (
    <div>
      <div className={s.toggle} data-ink="paper" role="group" aria-label="Show events as">
        {VIEWS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            className={s.option}
            aria-pressed={view === id}
            onClick={() => setView(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div hidden={view !== 'list'}>{list}</div>
      <div className={s.calendar} hidden={view !== 'calendar'}>
        <Calendar races={dated} renderedAt={renderedAt} />
      </div>
    </div>
  )
}
