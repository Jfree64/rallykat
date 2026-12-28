'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import AuthHeading from '../../components/Auth/AuthHeading'
import s from '../../components/Auth/auth.module.css'
import f from '../../components/Form/form.module.css'
import {
  AUTH_ERROR_REASONS,
  reasonFromErrorCode,
  type AuthErrorAction,
  type AuthErrorCopy,
  type AuthErrorReason,
} from './reasons'

const ACTIONS: Record<AuthErrorAction, { href: string; label: string }> = {
  login: { href: '/login', label: 'Back to sign in' },
  magic_link: { href: '/login', label: 'Get a new sign-in link' },
  forgot: { href: '/forgot-password', label: 'Reset your password' },
  signup: { href: '/signup', label: 'Create an account' },
  home: { href: '/', label: 'Back to events' },
}

// Supabase reports some failures in the URL fragment (#error_code=…), which
// the server never sees. Use it to sharpen a generic reason.
function reasonFromHash(): AuthErrorReason | null {
  const hash = new URLSearchParams(window.location.hash.slice(1))
  const code = hash.get('error_code') || hash.get('error')
  return code ? reasonFromErrorCode(code) : null
}

export default function AuthErrorDetails({ reason: initialReason }: { reason: AuthErrorReason }) {
  const [reason, setReason] = useState(initialReason)

  useEffect(() => {
    if (initialReason !== 'unknown' && initialReason !== 'invalid_link') return
    const fromHash = reasonFromHash()
    if (fromHash && fromHash !== 'unknown') setReason(fromHash)
  }, [initialReason])

  const copy: AuthErrorCopy = AUTH_ERROR_REASONS[reason]
  const actions: AuthErrorAction[] = copy.actions.includes('home') ? copy.actions : [...copy.actions, 'home']

  return (
    <>
      <AuthHeading title={copy.title} />
      {copy.body && <p className={s.body}>{copy.body}</p>}
      <div className={s.actions}>
        {actions.map((action, i) => (
          <Link
            key={action}
            href={ACTIONS[action].href}
            className={`${i === 0 ? f.buttonPrimary : action === 'home' ? f.buttonGhost : f.button} ${s.block}`}
          >
            {ACTIONS[action].label}
          </Link>
        ))}
      </div>
    </>
  )
}
