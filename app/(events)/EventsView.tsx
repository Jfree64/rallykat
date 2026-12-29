'use client'

import { useSyncExternalStore, type ReactNode } from 'react'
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
  list: ReactNode
  /** Null when no event has a date. */
  calendar: ReactNode | null
}

/** Switches the events section between the series list and the calendar. */
export default function EventsView({ list, calendar }: Props) {
  const view = useSyncExternalStore<View>(subscribe, getView, () => 'list')
  if (!calendar) return <>{list}</>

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
        {calendar}
      </div>
    </div>
  )
}
