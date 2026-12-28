import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import f from '../components/Form/form.module.css'
import { PROFILE_COLUMNS, type Profile } from '../lib/profile'
import { isSupabaseConfigured } from '../lib/supabase/config'
import { getCurrentUser } from '../lib/supabase/server'
import ProfileForm from './ProfileForm'
import s from './page.module.css'

export const metadata: Metadata = {
  title: 'Profile',
  robots: { index: false, follow: false },
}

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function AccountPage({ searchParams }: Props) {
  if (!isSupabaseConfigured) {
    return (
      <main className={s.page}>
        <div className={f.card}>
          <h1 className={f.title}>Accounts</h1>
          <p className={f.subtitle}>Accounts aren’t available yet.</p>
          <Link className={f.link} href="/">
            Back to events
          </Link>
        </div>
      </main>
    )
  }

  const auth = await getCurrentUser()
  if (!auth) redirect('/login?next=/account')
  const { supabase, user } = auth

  const { password } = await searchParams
  const passwordUpdated = password === 'updated'

  const { data: profile, error } = await supabase
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('id', user.id)
    .maybeSingle<Profile>()

  if (error) console.error('Error loading profile:', error)
  const onboarding = !profile?.username

  return (
    <main className={s.page}>
      <header className={s.header}>
        <div className={s.heading}>
          <h1 className={s.title}>{onboarding ? 'Set up your profile' : 'Profile'}</h1>
        </div>

        <div className={s.account}>
          <dl className={s.accountMeta}>
            <dt>Signed in as</dt>
            <dd>{user.email ?? 'Unknown email'}</dd>
          </dl>
          <div className={s.accountActions}>
            {profile?.username && (
              <Link className={f.button} href={`/u/${profile.username}`}>
                View profile
              </Link>
            )}
            <Link className={f.button} href="/auth/update-password">
              Change password
            </Link>
            <form method="post" action="/auth/signout">
              <button type="submit" className={f.buttonGhost}>
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>

      {passwordUpdated && (
        <div className={`${f.formSuccess} ${s.notice}`} role="status">
          Password updated.
        </div>
      )}

      {error ? (
        <div className={`${f.formError} ${s.notice}`} role="alert">
          Unable to load your profile. Refresh the page to try again.
        </div>
      ) : (
        <ProfileForm profile={profile ?? null} userId={user.id} />
      )}
    </main>
  )
}
