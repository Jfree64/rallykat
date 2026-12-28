import type { Metadata } from 'next'
import AuthShell from '../../components/Auth/AuthShell'
import { isSupabaseConfigured } from '../../lib/supabase/config'
import { firstParam, type SearchParams } from '../shared'
import AuthErrorDetails from './AuthErrorDetails'
import { isAuthErrorReason } from './reasons'

export const metadata: Metadata = {
  title: 'Sign-in problem',
  robots: { index: false },
}

export default async function AuthErrorPage({ searchParams }: { searchParams: SearchParams }) {
  const param = firstParam((await searchParams).reason)
  const reason = !isSupabaseConfigured ? 'not_configured' : isAuthErrorReason(param) ? param : 'unknown'

  return (
    <AuthShell>
      <AuthErrorDetails reason={reason} />
    </AuthShell>
  )
}
