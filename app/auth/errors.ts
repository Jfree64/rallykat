import { isAuthError, isAuthRetryableFetchError, isAuthWeakPasswordError } from '@supabase/supabase-js'
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from './shared'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const NETWORK_MESSAGE = 'Unable to reach the server. Check your connection and try again.'
export const NOT_CONFIGURED_MESSAGE = "Accounts aren't available yet."

export function getFormString(formData: FormData, name: string): string {
  const value = formData.get(name)
  return typeof value === 'string' ? value : ''
}

export function validateEmail(email: string): string | undefined {
  if (!email) return 'Enter your email address.'
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) return 'Enter a valid email address.'
  return undefined
}

export function validateNewPassword(password: string): string | undefined {
  if (!password) return 'Choose a password.'
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`
  if (password.length > MAX_PASSWORD_LENGTH) return `Use ${MAX_PASSWORD_LENGTH} characters or fewer.`
  return undefined
}

function errorCode(error: unknown): string | undefined {
  return isAuthError(error) ? error.code : undefined
}

export function isNetworkError(error: unknown): boolean {
  if (isAuthRetryableFetchError(error)) return true
  return errorCode(error) === 'request_timeout'
}

export function isRateLimited(error: unknown): boolean {
  if (!isAuthError(error)) return false
  return (
    error.status === 429 ||
    error.code === 'over_email_send_rate_limit' ||
    error.code === 'over_request_rate_limit'
  )
}

// Errors safe to show on flows that must not reveal whether an account exists
// (magic link, password reset, resend). Anything else gets the generic
// "check your email" response.
export function isDisclosableEmailError(error: unknown): boolean {
  if (isNetworkError(error) || isRateLimited(error)) return true
  const code = errorCode(error)
  return (
    code === 'email_address_invalid' ||
    code === 'email_address_not_authorized' ||
    code === 'email_provider_disabled' ||
    code === 'captcha_failed'
  )
}

export function weakPasswordMessage(error: unknown): string {
  const reasons = isAuthWeakPasswordError(error) ? error.reasons : []
  if (reasons.includes('pwned')) return 'That password appeared in a data breach. Choose a different one.'
  if (reasons.includes('characters')) return 'Use upper and lowercase letters, numbers and symbols.'
  return `Use at least ${MIN_PASSWORD_LENGTH} characters.`
}

// Friendly copy for an auth error. `fallback` covers anything unexpected.
export function describeAuthError(error: unknown, fallback: string): string {
  if (isNetworkError(error)) return NETWORK_MESSAGE

  switch (errorCode(error)) {
    case 'invalid_credentials':
      return "Email or password is incorrect."
    case 'email_not_confirmed':
      return 'Confirm your email first. Use the link in your email, or resend it below.'
    case 'over_email_send_rate_limit':
      return 'Too many emails sent. Try again in a few minutes.'
    case 'over_request_rate_limit':
      return 'Too many attempts. Try again in a few minutes.'
    case 'weak_password':
      return weakPasswordMessage(error)
    case 'same_password':
      return 'Choose a password different from your current one.'
    case 'signup_disabled':
      return 'New accounts are closed for now.'
    case 'email_address_invalid':
      return 'Enter a valid email address.'
    case 'email_address_not_authorized':
      return 'Unable to send email to that address. Use a different one.'
    case 'email_provider_disabled':
      return 'Email sign-in is turned off.'
    case 'user_banned':
      return 'This account is suspended. Contact a RallyKat organizer.'
    case 'captcha_failed':
      return 'The security check failed. Try again.'
    case 'session_not_found':
    case 'session_expired':
    case 'reauthentication_needed':
      return 'Your session expired. Sign in again to continue.'
  }

  if (isAuthError(error) && error.name === 'AuthSessionMissingError') {
    return 'Your session expired. Sign in again to continue.'
  }
  if (isRateLimited(error)) return 'Too many attempts. Try again in a few minutes.'
  return fallback
}

// Logs without dumping request bodies or tokens.
export function logAuthError(context: string, error: unknown) {
  if (isAuthError(error)) {
    console.error(`[auth] ${context}:`, error.code ?? error.name, error.status ?? '', error.message)
  } else {
    console.error(`[auth] ${context}:`, error)
  }
}
