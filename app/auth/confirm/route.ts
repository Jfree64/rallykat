import type { NextRequest } from 'next/server'
import { emailLinkHead, verifyEmailLink } from '../emailLink'

export const dynamic = 'force-dynamic'

// Token-hash links from our email templates when Supabase falls back to the
// Site URL (see supabase/templates).
export function GET(request: NextRequest) {
  return verifyEmailLink(request)
}

export const HEAD = emailLinkHead
