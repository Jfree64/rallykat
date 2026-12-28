import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { firstParam, resolveNextPath, type SearchParams } from '../auth/shared'
import AuthShell from '../components/Auth/AuthShell'
import NotConfigured from '../components/Auth/NotConfigured'
import { getOAuthProviders } from '../lib/oauthProviders'
import { isSupabaseConfigured } from '../lib/supabase/config'
import { getCurrentUser } from '../lib/supabase/server'
import SignupForm from './SignupForm'

export const metadata: Metadata = {
  title: 'Create account',
  description: 'Join the grid: vote on courses, track your series points, and hear about the next race first.',
}

export default async function SignupPage({ searchParams }: { searchParams: SearchParams }) {
  const next = resolveNextPath(firstParam((await searchParams).next))

  if (!isSupabaseConfigured) {
    return (
      <AuthShell>
        <NotConfigured />
      </AuthShell>
    )
  }

  if (await getCurrentUser()) redirect(next)

  return (
    <AuthShell>
      <SignupForm next={next} providers={await getOAuthProviders()} />
    </AuthShell>
  )
}
