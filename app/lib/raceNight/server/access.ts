import 'server-only'
import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import { createClient } from '../../supabase/server'

export type AccessProblem = 'accounts-off' | 'signed-out' | 'unavailable' | 'unverified' | 'no-list' | 'not-organizer'

export const ACCESS_MESSAGES: Record<AccessProblem, string> = {
  'accounts-off': 'Accounts aren’t set up on this site, so nobody can sign in as an organizer.',
  'signed-out': 'Sign in to run a race night.',
  unavailable: 'Sign-in isn’t answering right now, so your account can’t be checked. Try again in a moment.',
  unverified: 'Confirm your email address first, then come back.',
  'no-list': 'This build doesn’t have an organizer list. Set ORGANIZER_EMAILS in Netlify, for this kind of deploy and with the Functions scope. Then build it again: a build only sees settings from before it started.',
  'not-organizer': 'This account isn’t on the organizer list.',
}

const organizerEmails = () =>
  (process.env.ORGANIZER_EMAILS ?? '')
    .split(/[\s,;]+/)
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean)

/** Checked on the page and again on every request. Null means they're allowed in. */
export async function organizerProblem(): Promise<AccessProblem | null> {
  const supabase = await createClient()
  if (!supabase) return 'accounts-off'
  const { data, error } = await supabase.auth.getUser()
  // An outage isn't the same as being signed out: signing in again wouldn't help.
  if (isAuthRetryableFetchError(error)) return 'unavailable'
  if (error || !data.user) return 'signed-out'
  const email = data.user.email?.trim().toLowerCase()
  // An unconfirmed address could be anyone's.
  if (!email || !data.user.email_confirmed_at) return 'unverified'
  const allowed = organizerEmails()
  if (!allowed.length) return 'no-list'
  return allowed.includes(email) ? null : 'not-organizer'
}
