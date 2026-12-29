import type { ReactNode } from 'react'
import f from '../Form/form.module.css'
import PasswordInput from './PasswordInput'
import s from './auth.module.css'

function describedBy(...ids: (string | undefined)[]) {
  return ids.filter(Boolean).join(' ') || undefined
}

interface EmailFieldProps {
  id?: string
  label?: string
  defaultValue?: string
  error?: string
  autoFocus?: boolean
}

export function EmailField({ id = 'email', label = 'Email', defaultValue, error, autoFocus }: EmailFieldProps) {
  const errorId = `${id}-error`
  return (
    <div className={`${f.field} ${f.cell} ${s.field}`}>
      <label htmlFor={id} className={f.label}>
        {label}
      </label>
      <input
        id={id}
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        required
        autoFocus={autoFocus}
        defaultValue={defaultValue}
        placeholder="you@example.com"
        className={f.input}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(error ? errorId : undefined)}
      />
      {error && (
        <p id={errorId} className={f.error}>
          {error}
        </p>
      )}
    </div>
  )
}

interface PasswordFieldProps {
  id?: string
  label?: string
  autoComplete: 'current-password' | 'new-password'
  hint?: ReactNode
  error?: string
  required?: boolean
  minLength?: number
  autoFocus?: boolean
}

export function PasswordField({
  id = 'password',
  label = 'Password',
  autoComplete,
  hint,
  error,
  required,
  minLength,
  autoFocus,
}: PasswordFieldProps) {
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  return (
    <div className={`${f.field} ${f.cell} ${s.field}`}>
      <label htmlFor={id} className={f.label}>
        {label}
      </label>
      <PasswordInput
        id={id}
        name="password"
        autoComplete={autoComplete}
        required={required}
        minLength={minLength}
        autoFocus={autoFocus}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(error ? errorId : undefined, hint ? hintId : undefined)}
      >
        {hint && (
          <p id={hintId} className={`${f.hint} ${s.hint}`}>
            {hint}
          </p>
        )}
      </PasswordInput>
      {error && (
        <p id={errorId} className={f.error}>
          {error}
        </p>
      )}
    </div>
  )
}
