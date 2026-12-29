'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useId, useState } from 'react'
import s from './docs.module.css'

export interface SidebarItem {
  id: string
  title: string
  /** Null when there's nothing to read yet. */
  href: string | null
  children: SidebarItem[]
}

type ItemsProps = {
  items: SidebarItem[]
  pathname: string
  onNavigate: () => void
}

function Items({ items, pathname, onNavigate }: ItemsProps) {
  return (
    <ul>
      {items.map(({ id, title, href, children }) => (
        <li key={id}>
          {href ? (
            <Link
              href={href}
              className={s.sidebarLink}
              aria-current={pathname === href ? 'page' : undefined}
              onClick={onNavigate}
            >
              {title}
            </Link>
          ) : (
            <span className={`${s.sidebarLink} ${s.unwritten}`}>
              {title} <span className={s.soon}>Soon</span>
            </span>
          )}
          {children.length > 0 && <Items items={children} pathname={pathname} onNavigate={onNavigate} />}
        </li>
      ))}
    </ul>
  )
}

// Always open beside the page on wide screens. On small ones it folds away behind a button. The
// overview is the same list, so it goes without.
export default function Sidebar({ items }: { items: SidebarItem[] }) {
  const pathname = usePathname()
  const listId = useId()
  const [isOpen, setIsOpen] = useState(false)

  // Also covers the back button.
  const [openPath, setOpenPath] = useState(pathname)
  if (openPath !== pathname) {
    setOpenPath(pathname)
    setIsOpen(false)
  }

  if (pathname === '/docs') return null

  return (
    <nav className={s.sidebar} aria-label="Docs">
      <button
        type="button"
        className={s.sidebarToggle}
        aria-expanded={isOpen}
        aria-controls={listId}
        onClick={() => setIsOpen((open) => !open)}
      >
        All docs
        <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
          <path d={isOpen ? 'M0 8h20v4H0z' : 'M0 8h8V0h4v8h8v4h-8v8H8v-8H0z'} />
        </svg>
      </button>
      <div id={listId} className={`${s.sidebarList} ${isOpen ? s.open : ''}`}>
        <Items
          items={[{ id: 'overview', title: 'Overview', href: '/docs', children: [] }, ...items]}
          pathname={pathname}
          onNavigate={() => setIsOpen(false)}
        />
      </div>
    </nav>
  )
}
