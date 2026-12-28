// Reason codes for /auth/error. Only these known codes are rendered — never
// echo Supabase's error_description from the URL back onto the page.

export type AuthErrorAction = 'login' | 'magic_link' | 'forgot' | 'signup' | 'home'

export interface AuthErrorCopy {
  title: string
  body: string
  actions: AuthErrorAction[]
}

export const AUTH_ERROR_REASONS = {
  expired: {
    title: 'Link expired',
    body: 'Links work once and expire after an hour. Request a new one.',
    actions: ['magic_link', 'forgot'],
  },
  other_browser: {
    title: 'Open the link in the same browser',
    body: "If you were confirming your email, it's confirmed. Sign in. Otherwise request a new link and open it in this browser.",
    actions: ['login'],
  },
  invalid_link: {
    title: "That link didn't work",
    body: 'The link may be incomplete. Request a new one.',
    actions: ['magic_link', 'forgot'],
  },
  access_denied: {
    title: 'Sign-in cancelled',
    body: 'Nothing changed.',
    actions: ['login'],
  },
  oauth: {
    title: "Couldn't connect",
    body: 'Try again, or sign in with email.',
    actions: ['login'],
  },
  verify_email: {
    title: 'Confirm your email',
    body: 'Use the link in your email, then sign in.',
    actions: ['login'],
  },
  signup_disabled: {
    title: 'Sign-ups are paused',
    body: 'New accounts are closed for now.',
    actions: ['home'],
  },
  not_configured: {
    title: "Accounts aren't available yet",
    body: '',
    actions: ['home'],
  },
  unknown: {
    title: 'Sign-in failed',
    body: "Unable to sign you in. Try again, or contact a RallyKat organizer if it keeps happening.",
    actions: ['login'],
  },
} satisfies Record<string, AuthErrorCopy>

export type AuthErrorReason = keyof typeof AUTH_ERROR_REASONS

export function isAuthErrorReason(value: unknown): value is AuthErrorReason {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(AUTH_ERROR_REASONS, value)
}

export function authErrorPath(reason: AuthErrorReason): string {
  return `/auth/error?reason=${reason}`
}

// Maps Supabase error codes (and the OAuth `error` param) to a reason.
export function reasonFromErrorCode(code: string | null | undefined): AuthErrorReason {
  switch (code) {
    case 'otp_expired':
    case 'flow_state_expired':
    case 'flow_state_not_found':
      return 'expired'
    case 'pkce_code_verifier_not_found':
    case 'bad_code_verifier':
      return 'other_browser'
    case 'access_denied':
      return 'access_denied'
    case 'bad_oauth_state':
    case 'bad_oauth_callback':
    case 'oauth_provider_not_supported':
    case 'provider_disabled':
      return 'oauth'
    case 'provider_email_needs_verification':
    case 'email_not_confirmed':
      return 'verify_email'
    case 'signup_disabled':
      return 'signup_disabled'
    case 'validation_failed':
    case 'bad_jwt':
      return 'invalid_link'
    default:
      return 'unknown'
  }
}
