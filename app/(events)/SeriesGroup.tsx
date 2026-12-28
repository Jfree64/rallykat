'use client'

import { useId, useState, type ReactNode } from 'react'
import s from './page.module.css'

interface Props {
  name: string
  defaultCollapsed: boolean
  children: ReactNode
}

/** Collapsible series section; rows are server-rendered and passed in as children. */
export default function SeriesGroup({ name, defaultCollapsed, children }: Props) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed)
  const panelId = useId()

  return (
    <div className={s.series}>
      <h3 className={s.seriesHeading}>
        <button
          type="button"
          className={s.seriesToggle}
          aria-expanded={!collapsed}
          aria-controls={panelId}
          onClick={() => setCollapsed((value) => !value)}
        >
          <svg className={s.chevron} viewBox="0 0 12 12" aria-hidden="true" focusable="false">
            <path d="M3 1.5 9.5 6 3 10.5Z" fill="currentColor" />
          </svg>
          <span>{name}</span>
        </button>
      </h3>
      <div id={panelId} className={s.seriesPanel} hidden={collapsed}>
        {children}
      </div>
    </div>
  )
}
