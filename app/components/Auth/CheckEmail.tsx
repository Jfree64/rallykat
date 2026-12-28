'use client'

import Link from 'next/link'
import type { MouseEvent, ReactNode } from 'react'
import f from '../Form/form.module.css'
import AuthHeading from './AuthHeading'
import s from './auth.module.css'

interface CheckEmailProps {
  title?: string
  /** Main message. Mention the address with <EmailAddress />. */
  children: ReactNode
  tips?: ReactNode
  /** Extra actions above the reset link (e.g. a resend form). */
  actions?: ReactNode
  resetLabel?: string
  /** Where the reset link goes without JS; with JS, `onReset` runs instead. */
  resetHref: string
  onReset?: () => void
}

export function EmailAddress({ children }: { children: ReactNode }) {
  return <strong className={s.address}>{children}</strong>
}

// "Check your email" view that replaces a form after an email is sent.
export default function CheckEmail({
  title = 'Check your email',
  children,
  tips = 'Not there? Check spam.',
  actions,
  resetLabel = 'Use a different email',
  resetHref,
  onReset,
}: CheckEmailProps) {
  const handleReset = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!onReset) return
    event.preventDefault()
    onReset()
  }

  return (
    <>
      <AuthHeading title={title} focusOnMount />
      <p className={s.body}>{children}</p>
      {tips && <p className={s.tips}>{tips}</p>}
      <div className={s.actions}>
        {actions}
        <Link href={resetHref} className={`${f.buttonGhost} ${s.block}`} onClick={handleReset}>
          {resetLabel}
        </Link>
      </div>
    </>
  )
}
