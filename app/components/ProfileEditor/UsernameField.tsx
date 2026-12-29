'use client'

import { useEffect, useState } from 'react'
import { RESERVED_USERNAMES, USERNAME_PATTERN } from '../../lib/profile'
import { createClient } from '../../lib/supabase/client'
import { isSupabaseConfigured } from '../../lib/supabase/config'
import f from '../Form/form.module.css'
import s from './UsernameField.module.css'

type Status = 'idle' | 'short' | 'invalid' | 'reserved' | 'yours' | 'checking' | 'available' | 'taken' | 'unknown'

type Props = {
  id: string
  value: string
  onChange: (value: string) => void
  /** The signed-in user's id, to recognise their own row. */
  userId: string
  /** Username currently saved on the profile, if any. */
  savedUsername: string | null
  error?: string
  required?: boolean
}

const MESSAGES: Record<Status, string> = {
  idle: '',
  short: 'At least 3 characters.',
  invalid: 'Use 3–24 lowercase letters, numbers or underscores.',
  reserved: 'That username is reserved.',
  yours: 'That’s your current username.',
  checking: 'Checking availability…',
  available: 'Available',
  taken: 'That username is taken.',
  unknown: 'Couldn’t check availability right now.',
}

// Normalise as you type: lowercase, no leading "@", spaces/dashes → "_".
function clean(value: string) {
  return value.toLowerCase().replace(/^@+/, '').replace(/[\s-]+/g, '_')
}

function localStatus(value: string, savedUsername: string | null): Status | null {
  if (!value) return 'idle'
  if (value === savedUsername) return 'yours'
  if (/^[a-z0-9_]{1,2}$/.test(value)) return 'short'
  if (!USERNAME_PATTERN.test(value)) return 'invalid'
  if (RESERVED_USERNAMES.has(value)) return 'reserved'
  return null
}

export default function UsernameField({ id, value, onChange, userId, savedUsername, error, required }: Props) {
  const [remote, setRemote] = useState<{ value: string; status: Status } | null>(null)
  const local = localStatus(value, savedUsername)

  useEffect(() => {
    if (local !== null) return
    const supabase = createClient()
    if (!supabase) return

    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      const { data, error: queryError } = await supabase
        .from('profiles')
        .select('id')
        .eq('username', value)
        .abortSignal(controller.signal)
        .maybeSingle()
      if (controller.signal.aborted) return
      let status: Status = 'available'
      if (queryError) status = 'unknown'
      else if (data) status = data.id === userId ? 'yours' : 'taken'
      setRemote({ value, status })
    }, 400)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [value, local, userId])

  const status: Status =
    local ?? (!isSupabaseConfigured ? 'unknown' : remote?.value === value ? remote.status : 'checking')
  const hintId = `${id}-hint`
  const statusId = `${id}-status`
  const errorId = `${id}-error`
  const invalid = Boolean(error) || status === 'invalid' || status === 'reserved' || status === 'taken'
  const describedBy = [hintId, status !== 'idle' && statusId, error && errorId].filter(Boolean).join(' ')

  return (
    <div className={`${f.field} ${f.cell}`}>
      <label className={f.label} htmlFor={id}>
        Username
      </label>
      <div className={s.inputWrap}>
        <span className={s.at} aria-hidden="true">
          @
        </span>
        <input
          id={id}
          name="username"
          className={`${f.input} ${s.input}`}
          value={value}
          onChange={(e) => onChange(clean(e.target.value))}
          required={required}
          minLength={3}
          maxLength={24}
          pattern="[a-z0-9_]{3,24}"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="next"
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
        />
      </div>
      <p id={hintId} className={f.hint}>
        Your page: /u/{value || 'username'} · 3–24 characters: a–z, 0–9 and _
      </p>
      <p id={statusId} className={`${s.status} ${s[status]}`} aria-live="polite">
        {status !== 'idle' && !error && (
          <>
            <span className={s.icon} aria-hidden="true">
              {status === 'available' || status === 'yours'
                ? '✓'
                : status === 'checking' || status === 'short'
                  ? '…'
                  : '✕'}
            </span>
            {MESSAGES[status]}
          </>
        )}
      </p>
      {error && (
        <p id={errorId} className={f.error}>
          {error}
        </p>
      )}
    </div>
  )
}
