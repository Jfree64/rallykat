'use client'

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import s from './page.module.css'

/** What each tab does. The current one, and ones that can't be opened right now, do nothing. */
export interface Tabs {
  current: 'courses' | 'draw' | 'video'
  courses?: () => void
  draw?: () => void
  video?: () => void
}

const TABS = [
  { id: 'courses', label: 'Courses' },
  { id: 'draw', label: 'Draw' },
  { id: 'video', label: 'Video' },
] as const

type Props = {
  title: string
  tabs: Tabs
  children: ReactNode
  /** Buttons that stay in reach while the rest scrolls. */
  footer?: ReactNode
  /** Puts the focus on the title, for when the tab that opened this is gone. */
  focusOnMount?: boolean
}

/** The console. It stands beside the map, or under it on phones. */
export default function Panel({ title, tabs, children, footer, focusOnMount }: Props) {
  const [open, setOpen] = useState(true)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const contentId = useId()

  useEffect(() => {
    if (focusOnMount) titleRef.current?.focus()
  }, [focusOnMount])

  return (
    <section className={s.panel} aria-label={title} data-open={open}>
      <h1 ref={titleRef} tabIndex={-1} className={s.title}>{title}</h1>
      <div className={s.head}>
        <div className={s.tabs} role="group" aria-label="Mapmaker">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className={s.tab}
              aria-pressed={id === tabs.current}
              disabled={id !== tabs.current && !tabs[id]}
              onClick={id === tabs.current ? undefined : tabs[id]}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={s.collapse}
          aria-label={open ? 'Hide controls' : 'Show controls'}
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => setOpen(!open)}
        >
          <svg viewBox="0 0 18 18" aria-hidden="true" focusable="false">
            <path d="M0 6h18v6H0z" />
            {!open && <path d="M6 0h6v18H6z" />}
          </svg>
        </button>
      </div>
      <div id={contentId} className={s.body} hidden={!open}>
        <div className={s.scroll}>{children}</div>
        {footer && <div className={s.footer}>{footer}</div>}
      </div>
    </section>
  )
}
