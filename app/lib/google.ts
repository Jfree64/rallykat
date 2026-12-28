import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { cookies } from 'next/headers'

// Google sign-in on our own domain. Supabase's built-in flow sends riders
// through <ref>.supabase.co, and Google shows them that address. Here Google
// returns to /auth/google/callback, which hands the ID token to Supabase.

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID?.trim() ?? ''
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET?.trim() ?? ''
const SITE_ORIGIN = (process.env.NEXT_PUBLIC_SITE_URL ?? '').trim().replace(/\/+$/, '')
const REDIRECT_URI = `${SITE_ORIGIN}/auth/google/callback`

const FLOW_COOKIE = 'rk-google'
const FLOW_COOKIE_PATH = '/auth/google'
const FLOW_MAX_AGE = 10 * 60

interface GoogleFlow {
  state: string
  nonce: string
  verifier: string
  next: string
}

const randomToken = () => randomBytes(32).toString('base64url')

// Google only accepts redirect URIs listed in its console, with no wildcards,
// so deploy previews and local servers keep using Supabase's flow.
export function canUseOwnGoogleFlow(origin: string): boolean {
  return Boolean(CLIENT_ID && CLIENT_SECRET && SITE_ORIGIN && origin === SITE_ORIGIN)
}

// Remembers this attempt in a short-lived cookie and returns Google's URL.
export async function startGoogleSignIn(next: string): Promise<string> {
  const flow: GoogleFlow = { state: randomToken(), nonce: randomToken(), verifier: randomToken(), next }
  const cookieStore = await cookies()
  cookieStore.set(FLOW_COOKIE, JSON.stringify(flow), {
    httpOnly: true,
    sameSite: 'lax',
    secure: SITE_ORIGIN.startsWith('https://'),
    path: FLOW_COOKIE_PATH,
    maxAge: FLOW_MAX_AGE,
  })

  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  url.search = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: 'openid email profile',
    state: flow.state,
    // Supabase hashes the raw nonce and compares it with the one in the token.
    nonce: createHash('sha256').update(flow.nonce).digest('hex'),
    code_challenge: createHash('sha256').update(flow.verifier).digest('base64url'),
    code_challenge_method: 'S256',
  }).toString()
  return url.toString()
}

// Reads and clears the attempt, so each one can only be finished once.
export async function takeGoogleFlow(): Promise<GoogleFlow | null> {
  const cookieStore = await cookies()
  const raw = cookieStore.get(FLOW_COOKIE)?.value
  if (!raw) return null
  cookieStore.set(FLOW_COOKIE, '', { path: FLOW_COOKIE_PATH, maxAge: 0 })
  try {
    const flow = JSON.parse(raw)
    return flow?.state && flow?.nonce && flow?.verifier ? flow : null
  } catch {
    return null
  }
}

export async function exchangeGoogleCode(code: string, verifier: string) {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    cache: 'no-store',
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      redirect_uri: REDIRECT_URI,
      code,
      code_verifier: verifier,
    }),
  })
  const data = await response.json()
  if (!response.ok || !data.id_token) throw new Error(`Google token exchange failed: ${data.error ?? response.status}`)
  return { idToken: data.id_token as string, accessToken: data.access_token as string | undefined }
}
