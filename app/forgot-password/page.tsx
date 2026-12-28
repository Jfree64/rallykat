import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { firstParam, resolveNextPath, type SearchParams } from '../auth/shared'
import AuthShell from '../components/Auth/AuthShell'
import NotConfigured from '../components/Auth/NotConfigured'
import { isSupabaseConfigured } from '../lib/supabase/config'
import { getCurrentUser } from '../lib/supabase/server'
import ForgotPasswordForm from './ForgotPasswordForm'

export const metadata: Metadata = {
  title: 'Reset password',
  robots: { index: false },
}

export default async function ForgotPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  if (!isSupabaseConfigured) {
    return (
      <AuthShell>
        <NotConfigured />
      </AuthShell>
    )
  }

  if (await getCurrentUser()) redirect(resolveNextPath(firstParam((await searchParams).next)))

  return (
    <AuthShell>
      <ForgotPasswordForm />
    </AuthShell>
  )
}
