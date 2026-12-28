import type { ReactNode } from 'react'
import f from '../Form/form.module.css'
import s from './auth.module.css'

// Page wrapper for auth screens: clears the fixed nav and centers a glass card.
export default function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className={s.page}>
      <section className={`${f.card} ${s.card}`} aria-labelledby="auth-heading">
        {children}
      </section>
    </main>
  )
}
