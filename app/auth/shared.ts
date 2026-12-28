// Shared by auth server actions, route handlers and client forms. Keep this
// free of server-only imports.

import { safeNextPath } from '../lib/safeRedirect'

// Matches minimum_password_length in supabase/config.toml. Supabase (bcrypt)
// rejects anything over 72 characters.
export const MIN_PASSWORD_LENGTH = 8
export const MAX_PASSWORD_LENGTH = 72

export type AuthField = 'email' | 'password'

export type AuthIntent =
  | 'password'
  | 'magic_link'
  | 'resend'
  | 'signup'
  | 'reset'
  | 'update_password'

export interface AuthFormState {
  status: 'idle' | 'error' | 'success'
  /** Which flow produced this state, so the UI can pick the right view. */
  intent?: AuthIntent
  message?: string
  fieldErrors?: Partial<Record<AuthField, string>>
  /** Echoed back so the email survives React's post-action form reset. */
  email?: string
  /** Sign-in failed because the address hasn't been confirmed yet. */
  needsConfirmation?: boolean
}

export const INITIAL_AUTH_STATE: AuthFormState = { status: 'idle' }

type SearchParamValue = string | string[] | undefined
export type SearchParams = Promise<Record<string, SearchParamValue>>

export function firstParam(value: SearchParamValue): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

const AUTH_ENTRY_PATHS = ['/login', '/signup', '/forgot-password']

// safeNextPath, plus: never send a signed-in rider back to a sign-in page or
// auth handler (those redirect signed-in riders, which would loop).
export function resolveNextPath(next: string | null | undefined, fallback = '/account'): string {
  const path = safeNextPath(next, fallback)
  const pathname = path.split(/[?#]/)[0].replace(/(.)\/+$/, '$1')
  const isAuthRoute =
    AUTH_ENTRY_PATHS.includes(pathname) || (pathname.startsWith('/auth/') && pathname !== '/auth/update-password')
  return isAuthRoute ? fallback : path
}

// Absolute URL Supabase sends people back to after an email link or OAuth.
export function authCallbackUrl(origin: string, next: string): string {
  return `${origin}/auth/callback?next=${encodeURIComponent(next)}`
}
