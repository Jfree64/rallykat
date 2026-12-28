import type { EmailOtpType } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '../lib/supabase/server'
import { logAuthError } from './errors'
import { authErrorPath, reasonFromErrorCode, type AuthErrorReason } from './error/reasons'
import { resolveNextPath } from './shared'

const EMAIL_OTP_TYPES = ['signup', 'email', 'magiclink', 'recovery', 'invite', 'email_change'] as const

function isEmailOtpType(value: string | null): value is EmailOtpType {
  return EMAIL_OTP_TYPES.some((type) => type === value)
}

// Verifies a token-hash link from our email templates (supabase/templates).
// Unlike the PKCE ?code= flow, these work when opened on a different device or
// browser. Used by /auth/confirm and /auth/callback.
export async function verifyEmailLink(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const fail = (reason: AuthErrorReason) => NextResponse.redirect(new URL(authErrorPath(reason), request.url))

  const tokenHash = searchParams.get('token_hash')
  const type = searchParams.get('type')
  if (!tokenHash || !isEmailOtpType(type)) return fail('invalid_link')

  const supabase = await createClient()
  if (!supabase) return fail('not_configured')

  const fallback = type === 'recovery' ? '/auth/update-password' : '/account'
  const done = () => NextResponse.redirect(new URL(resolveNextPath(searchParams.get('next'), fallback), request.url))

  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash })
  if (error) {
    // Already used, e.g. a double tap or a link preview in this browser: if
    // the rider is signed in anyway, carry on. An email change still needs a
    // working link, so that one always reports the error.
    if (type !== 'email_change') {
      const { data } = await supabase.auth.getUser()
      if (data.user) return done()
    }
    logAuthError(`verify ${type}`, error)
    return fail(reasonFromErrorCode(error.code))
  }

  return done()
}

// Link checkers and previews often send HEAD first. Answer without verifying,
// so they don't use up the one-time token.
export function emailLinkHead() {
  return new Response(null, { status: 200 })
}
