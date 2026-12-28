import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '../../lib/supabase/server'
import { logAuthError } from '../errors'

export const dynamic = 'force-dynamic'

// POST only, from <SignOutButton /> (a plain form, so it works without JS).
// No revalidatePath: the 303 is a full navigation, and the nav reads the
// session from cookies, so there's no cached page to refresh.
export async function POST(request: NextRequest) {
  // Browsers flag cross-site form posts; don't let other sites sign riders out.
  if (request.headers.get('sec-fetch-site') === 'cross-site') {
    return new NextResponse('Forbidden', { status: 403 })
  }

  const hasSession = request.cookies.getAll().some(({ name }) => name.startsWith('sb-'))
  const supabase = hasSession ? await createClient() : null
  if (supabase) {
    // 'local' signs out this device only, not the rider's phone at the race.
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (error) {
      // e.g. Supabase unreachable: still drop the session cookies here.
      logAuthError('sign out', error)
      const cookieStore = await cookies()
      cookieStore
        .getAll()
        .filter(({ name }) => name.startsWith('sb-'))
        .forEach(({ name }) => cookieStore.delete(name))
    }
  }

  // 303 so the browser follows up with a GET.
  return NextResponse.redirect(new URL('/', request.url), { status: 303 })
}

// Signing out on GET would let any link or <img> log people out.
export function GET(request: NextRequest) {
  return NextResponse.redirect(new URL('/', request.url), { status: 303 })
}
