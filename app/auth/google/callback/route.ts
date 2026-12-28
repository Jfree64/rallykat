import { NextResponse, type NextRequest } from 'next/server'
import { exchangeGoogleCode, takeGoogleFlow } from '../../../lib/google'
import { createClient } from '../../../lib/supabase/server'
import { logAuthError } from '../../errors'
import { authErrorPath, reasonFromErrorCode, type AuthErrorReason } from '../../error/reasons'
import { resolveNextPath } from '../../shared'

export const dynamic = 'force-dynamic'

// Where Google sends riders back to when sign-in runs on our own domain.
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const fail = (reason: AuthErrorReason) => NextResponse.redirect(new URL(authErrorPath(reason), request.url))

  const flow = await takeGoogleFlow()
  const googleError = searchParams.get('error')
  if (googleError) return fail(googleError === 'access_denied' ? 'access_denied' : 'oauth')

  // The state must match this browser's own attempt.
  const code = searchParams.get('code')
  if (!flow || !code || searchParams.get('state') !== flow.state) return fail('oauth')

  const supabase = await createClient()
  if (!supabase) return fail('not_configured')

  try {
    const { idToken, accessToken } = await exchangeGoogleCode(code, flow.verifier)
    const { error } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: idToken,
      access_token: accessToken,
      nonce: flow.nonce,
    })
    if (error) {
      logAuthError('google id token', error)
      return fail(reasonFromErrorCode(error.code))
    }
  } catch (error) {
    logAuthError('google code exchange', error)
    return fail('oauth')
  }

  return NextResponse.redirect(new URL(resolveNextPath(flow.next), request.url))
}
