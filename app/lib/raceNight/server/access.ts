import 'server-only'
import { isSupabaseConfigured } from '../../supabase/config'
import { getCurrentUser } from '../../supabase/server'

export type AccessProblem = 'accounts-off' | 'signed-out' | 'unverified' | 'no-list' | 'not-organizer'

export const ACCESS_MESSAGES: Record<AccessProblem, string> = {
  'accounts-off': 'Accounts aren’t set up on this site, so nobody can sign in as an organizer.',
  'signed-out': 'Sign in to run a race night.',
  unverified: 'Confirm your email address first, then come back.',
  'no-list': 'No organizers are set up yet. Add your email to ORGANIZER_EMAILS in Netlify, then redeploy.',
  'not-organizer': 'This account isn’t on the organizer list.',
}

const organizerEmails = () =>
  (process.env.ORGANIZER_EMAILS ?? '')
    .split(/[\s,;]+/)
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean)

/** Checked on the page and again on every request. Null means they're allowed in. */
export async function organizerProblem(): Promise<AccessProblem | null> {
  if (!isSupabaseConfigured) return 'accounts-off'
  const auth = await getCurrentUser()
  if (!auth) return 'signed-out'
  const email = auth.user.email?.trim().toLowerCase()
  // An unconfirmed address could be anyone's.
  if (!email || !auth.user.email_confirmed_at) return 'unverified'
  const allowed = organizerEmails()
  if (!allowed.length) return 'no-list'
  return allowed.includes(email) ? null : 'not-organizer'
}
