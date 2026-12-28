import type { ReactNode } from 'react'
import f from '../Form/form.module.css'
import s from './auth.module.css'

interface SignOutButtonProps {
  /** Button class. Defaults to the shared secondary button. */
  className?: string
  children?: ReactNode
}

// Plain POST to /auth/signout so it works without JS and can't be triggered by
// a link. The form is display: contents, so the button lays out like a sibling.
export default function SignOutButton({ className = f.button, children = 'Sign out' }: SignOutButtonProps) {
  return (
    <form method="post" action="/auth/signout" className={s.signOutForm}>
      <button type="submit" className={className}>
        {children}
      </button>
    </form>
  )
}
