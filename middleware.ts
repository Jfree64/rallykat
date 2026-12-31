import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from './app/lib/supabase/middleware'

// Same as USERNAME_PATTERN in app/lib/profile.ts (not imported, to keep zod
// out of the middleware bundle).
const USERNAME = /^[a-z0-9_]{3,24}$/

// Public profiles and their cards are ISR-cached per username, so turn junk away before it
// gets a cache entry. Never touches Supabase.
function checkProfilePath(request: NextRequest) {
  // No route matches this, so it shows app/not-found.tsx, which is static.
  const notFound = () => NextResponse.rewrite(new URL('/not-found', request.url), { status: 404 })
  const [, , raw = '', ...rest] = request.nextUrl.pathname.split('/')
  let username: string
  try {
    username = decodeURIComponent(raw).trim().replace(/^@/, '').toLowerCase()
  } catch {
    return notFound()
  }
  if (!USERNAME.test(username)) return notFound()
  if (username !== raw) {
    const url = request.nextUrl.clone()
    url.pathname = ['/u', username, ...rest].join('/')
    return NextResponse.redirect(url, 308)
  }
  return NextResponse.next()
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (pathname === '/u' || pathname.startsWith('/u/')) return checkProfilePath(request)
  return updateSession(request)
}

// Only run on routes that read the session server-side, plus /u/* (no
// Supabase there; its share images validate the name themselves), so public
// pages stay static and never wait on Supabase.
// The browser client refreshes tokens on its own everywhere else.
export const config = {
  matcher: ['/map', '/race-night', '/api/race-night/:path*', '/account/:path*', '/login', '/signup', '/forgot-password', '/auth/:path*', '/u', '/u/:username', '/u/:username/card'],
}
