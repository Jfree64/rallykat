import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { firstParam, resolveNextPath, type SearchParams } from '../auth/shared'
import AuthShell from '../components/Auth/AuthShell'
import NotConfigured from '../components/Auth/NotConfigured'
import { getOAuthProviders } from '../lib/oauthProviders'
import { isSupabaseConfigured } from '../lib/supabase/config'
import { getCurrentUser } from '../lib/supabase/server'
import LoginForm from './LoginForm'

export const metadata: Metadata = {
  title: 'Sign in',
  description: 'Sign in to RallyKat.',
}

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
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
      <LoginForm next={next} providers={await getOAuthProviders()} />
    </AuthShell>
  )
}
