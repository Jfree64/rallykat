'use client'

import type { ButtonHTMLAttributes, MouseEvent, ReactNode } from 'react'
import { useFormStatus } from 'react-dom'
import f from '../Form/form.module.css'
import s from './auth.module.css'

const VARIANTS = { primary: f.buttonPrimary, secondary: f.button, ghost: f.buttonGhost }

interface SubmitButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  /** Shown (with a spinner) while this button's submission is in flight. */
  pendingLabel?: ReactNode
  variant?: keyof typeof VARIANTS
  /** Full width. Defaults to true. */
  block?: boolean
}

// Submit button with pending state. When several buttons share a form, give
// each a name/value so only the one that was pressed shows the spinner.
export default function SubmitButton({
  children,
  pendingLabel,
  variant = 'primary',
  block = true,
  className,
  name,
  value,
  onClick,
  ...rest
}: SubmitButtonProps) {
  const { pending, data } = useFormStatus()
  const isActive = pending && (!name || data.get(name) === String(value))

  // aria-disabled rather than disabled keeps focus on the button while pending.
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (pending) {
      event.preventDefault()
      return
    }
    onClick?.(event)
  }

  const classes = [VARIANTS[variant], s.submit, block && s.block, className].filter(Boolean).join(' ')

  return (
    <button
      {...rest}
      type="submit"
      name={name}
      value={value}
      className={classes}
      aria-disabled={pending || undefined}
      onClick={handleClick}
    >
      {isActive && <span className={s.spinner} aria-hidden="true" />}
      {isActive && pendingLabel ? pendingLabel : children}
    </button>
  )
}
