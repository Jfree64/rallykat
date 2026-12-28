import Link from 'next/link'
import f from '../Form/form.module.css'
import AuthHeading from './AuthHeading'
import s from './auth.module.css'

// Shown in place of auth forms when the Supabase env vars aren't set.
export default function NotConfigured() {
  return (
    <>
      <AuthHeading
        title="Accounts aren't available yet"
      />
      <div className={s.actions}>
        <Link href="/" className={`${f.buttonPrimary} ${s.block}`}>
          See events
        </Link>
        <Link href="/leaderboard" className={`${f.button} ${s.block}`}>
          Leaderboard
        </Link>
      </div>
      {process.env.NODE_ENV === 'development' && (
        <p className={s.devHint}>
          Dev: set <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> in{' '}
          <code>.env.local</code> (see <code>.env.example</code>).
        </p>
      )}
    </>
  )
}
