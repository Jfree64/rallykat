import type { ReactNode } from 'react'
import Liquid from '../acid/Liquid'
import s from './auth.module.css'

// Page wrapper for auth screens: the form beside a checkered flag, or above it on phones.
export default function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className={s.page} data-ink="acid">
      <section className={s.slip} aria-labelledby="auth-heading">
        {children}
      </section>
      <div className={s.flag}>
        <Liquid rows={9} seed={2} />
      </div>
    </main>
  )
}
