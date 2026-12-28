import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '../../lib/supabase/server'
import { emailLinkHead, verifyEmailLink } from '../emailLink'
import { logAuthError } from '../errors'
import { authErrorPath, reasonFromErrorCode, type AuthErrorReason } from '../error/reasons'
import { resolveNextPath } from '../shared'

export const dynamic = 'force-dynamic'

// Where auth sends people back to the site:
// - our email templates append ?token_hash=… to this URL, so links return to
//   whichever origin (port, deploy preview) the email was requested from;
// - OAuth and Supabase's default templates arrive with a PKCE ?code=….
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  if (searchParams.has('token_hash')) return verifyEmailLink(request)

  const fail = (reason: AuthErrorReason) => NextResponse.redirect(new URL(authErrorPath(reason), request.url))

  // Supabase appends these when the link was bad or the provider said no.
  const upstreamError = searchParams.get('error_code') || searchParams.get('error')
  if (upstreamError) return fail(reasonFromErrorCode(upstreamError))

  const code = searchParams.get('code')
  if (!code) return fail('invalid_link')

  const supabase = await createClient()
  if (!supabase) return fail('not_configured')

  const flowId = searchParams.get('sb_flow_id')
  const { error } = await supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined)
  if (error) {
    logAuthError('code exchange', error)
    return fail(reasonFromErrorCode(error.code))
  }

  return NextResponse.redirect(new URL(resolveNextPath(searchParams.get('next')), request.url))
}

export const HEAD = emailLinkHead
