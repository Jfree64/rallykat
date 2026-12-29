'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { DESKTOP_QUERY } from './breakpoint'
import s from './index.module.css'

// Forgives the pointer briefly slipping off the menu.
const CLOSE_DELAY_MS = 150

type AccountMenuProps = {
  username: string | null
  isCurrent: boolean
  onNavigate?: () => void
  /** The avatar. */
  children: ReactNode
}

// The nav avatar, with a dropdown on hover or keyboard focus (desktop only).
// The avatar itself links to /account, which has the same actions, so taps on
// touch screens go straight there.
export default function AccountMenu({ username, isCurrent, onNavigate, children }: AccountMenuProps) {
  const pathname = usePathname()
  const panelId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLAnchorElement>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const isRestoringFocus = useRef(false)
  const [isOpen, setIsOpen] = useState(false)

  const open = () => {
    clearTimeout(closeTimer.current)
    if (window.matchMedia(DESKTOP_QUERY).matches) setIsOpen(true)
  }

  const close = () => {
    clearTimeout(closeTimer.current)
    setIsOpen(false)
  }

  const handleNavigate = () => {
    close()
    onNavigate?.()
  }

  useEffect(() => () => clearTimeout(closeTimer.current), [])

  useEffect(() => {
    if (!isOpen) return
    // On the document, so Escape also works when the menu was opened by hover.
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (rootRef.current?.contains(document.activeElement)) {
        // Focusing the avatar normally opens the menu.
        isRestoringFocus.current = true
        triggerRef.current?.focus()
        isRestoringFocus.current = false
      }
      setIsOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [isOpen])

  const onPointerEnter = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') open()
  }

  const onPointerLeave = () => {
    clearTimeout(closeTimer.current)
    closeTimer.current = setTimeout(() => {
      // Don't hide the menu from under someone tabbing through it.
      if (!rootRef.current?.querySelector(':focus-visible')) setIsOpen(false)
    }, CLOSE_DELAY_MS)
  }

  const onFocus = (e: FocusEvent) => {
    if (!isRestoringFocus.current && e.target.matches(':focus-visible')) open()
  }

  const onBlur = (e: FocusEvent) => {
    const root = rootRef.current
    if (e.relatedTarget instanceof Node) {
      if (!root?.contains(e.relatedTarget)) close()
      return
    }
    // No relatedTarget: focus may have moved into an iframe, which becomes the activeElement.
    requestAnimationFrame(() => {
      const active = document.activeElement
      if (active && active !== document.body && !root?.contains(active)) close()
    })
  }

  const profileHref = username ? `/u/${username}` : '/account'

  return (
    <div
      ref={rootRef}
      className={s.accountMenu}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onFocus={onFocus}
      onBlur={onBlur}
    >
      <Link
        ref={triggerRef}
        href="/account"
        prefetch={false}
        className={s.account}
        aria-label="Account"
        aria-current={isCurrent ? 'page' : undefined}
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={handleNavigate}
      >
        {children}
      </Link>
      <div id={panelId} className={`${s.accountPanel} ${isOpen ? s.open : ''}`}>
        <ul className={s.accountList}>
          <li>
            <Link
              href={profileHref}
              prefetch={false}
              className={s.accountItem}
              aria-current={pathname === profileHref ? 'page' : undefined}
              onClick={handleNavigate}
            >
              {username ? 'View profile' : 'Set up profile'}
            </Link>
          </li>
          <li>
            <Link
              href="/auth/update-password"
              prefetch={false}
              className={s.accountItem}
              aria-current={pathname === '/auth/update-password' ? 'page' : undefined}
              onClick={handleNavigate}
            >
              Change password
            </Link>
          </li>
          <li className={s.accountSignOut}>
            <form method="post" action="/auth/signout">
              <button type="submit" className={s.accountItem}>
                Sign out
              </button>
            </form>
          </li>
        </ul>
      </div>
    </div>
  )
}
