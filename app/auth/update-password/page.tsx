import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import AuthShell from '../../components/Auth/AuthShell'
import NotConfigured from '../../components/Auth/NotConfigured'
import { isSupabaseConfigured } from '../../lib/supabase/config'
import { getCurrentUser } from '../../lib/supabase/server'
import UpdatePasswordForm from './UpdatePasswordForm'

export const metadata: Metadata = {
  title: 'Set a new password',
  robots: { index: false },
}

// Reached from a password-reset link (which signs the rider in first) or
// from the account page.
export default async function UpdatePasswordPage() {
  if (!isSupabaseConfigured) {
    return (
      <AuthShell>
        <NotConfigured />
      </AuthShell>
    )
  }

  const current = await getCurrentUser()
  if (!current) redirect('/login?next=/auth/update-password')

  return (
    <AuthShell>
      <UpdatePasswordForm email={current.user.email ?? ''} />
    </AuthShell>
  )
}
