import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { SUPABASE_KEY, SUPABASE_URL, isSupabaseConfigured } from './config'

// Paths that require a signed-in user. Anything else just gets its session refreshed.
const PROTECTED_PREFIXES = ['/account']

// Refreshes the Supabase session cookie and gates protected routes.
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request })
  if (!isSupabaseConfigured) return response

  const { pathname, search } = request.nextUrl
  // /auth/* handlers do their own auth work, so only refresh the session there.
  const verifyUser = !pathname.startsWith('/auth/')

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value))
      },
    },
  })

  // Do not run code between createServerClient and the auth call: it refreshes
  // the session if needed and writes the new cookies via setAll above.
  // getUser() asks Supabase Auth, so a revoked session's cookies get cleared.
  const isSignedIn = verifyUser
    ? Boolean((await supabase.auth.getUser()).data.user)
    : Boolean((await supabase.auth.getClaims()).data?.claims?.sub)

  const isProtected = PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  // Only redirect page loads. Server Action POSTs pass through so the action
  // can report an expired session without losing the rider's form input.
  const isNavigation = request.method === 'GET' || request.method === 'HEAD'

  if (!isSignedIn && isProtected && isNavigation) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = ''
    url.searchParams.set('next', `${pathname}${search}`)
    const redirect = NextResponse.redirect(url)
    // Carry over any cookie changes (e.g. a cleared, expired session).
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c))
    return redirect
  }

  return response
}
