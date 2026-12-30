import Link from 'next/link'
import type { ReactNode } from 'react'
import s from './index.module.css'

// Icons where there's no room for words. The words stay for screen readers.
function Tool({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <svg className={s.toolIcon} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        {children}
      </svg>
      <span className={s.toolLabel}>{label}</span>
    </>
  )
}

/** Only organizers can open these. */
export default function OrganizerTools({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <>
      <Link
        href="/map"
        prefetch={false}
        className={s.tool}
        aria-current={pathname === '/map' ? 'page' : undefined}
        onClick={onNavigate}
      >
        <Tool label="Map">
          <path d="M12 21.5c4.7-4.9 7-8.7 7-12a7 7 0 0 0-14 0c0 3.3 2.3 7.1 7 12Z" />
          <circle cx="12" cy="9.5" r="2.5" />
        </Tool>
      </Link>
      {/* Not a <Link>: only a full page load gets the copy that works without a signal. */}
      <a href="/race-night" className={s.tool}>
        <Tool label="Race night">
          <circle cx="12" cy="14" r="7.5" />
          <path d="M12 14V9.5M12 6.5v-4M9 2.5h6M17.5 8.5l2-2" />
        </Tool>
      </a>
    </>
  )
}
