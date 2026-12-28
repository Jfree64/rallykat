import 'server-only'
import { headers } from 'next/headers'

const FALLBACK_SITE_URL = 'http://localhost:3000'
const HOST_PATTERN = /^[a-z0-9.-]+(:\d{1,5})?$/i

// Proxies may send comma-separated lists; the first entry is the client-facing value.
function firstValue(value: string | null): string | null {
  const first = value?.split(',')[0]?.trim()
  return first || null
}

// Origin the visitor actually used (e.g. a Netlify deploy preview), or null if
// the headers don't describe one. Supabase still checks redirect URLs against
// the project's allow list, so a spoofed Host can't send auth links elsewhere.
export function originFromHeaders(h: Headers): string | null {
  const host = firstValue(h.get('x-forwarded-host')) ?? firstValue(h.get('host'))
  if (!host || !HOST_PATTERN.test(host)) return null

  const forwardedProto = firstValue(h.get('x-forwarded-proto'))?.toLowerCase()
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(host)
  const proto =
    forwardedProto === 'http' || forwardedProto === 'https' ? forwardedProto : isLocal ? 'http' : 'https'

  return `${proto}://${host}`
}

function envSiteUrl(): string | null {
  const url = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  return url ? url.replace(/\/+$/, '') : null
}

// Absolute site origin (no trailing slash) for building auth redirect URLs in
// Server Actions. Route handlers can use request.nextUrl.origin instead.
export async function getSiteUrl(): Promise<string> {
  const fromHeaders = originFromHeaders(await headers())
  return fromHeaders ?? envSiteUrl() ?? FALLBACK_SITE_URL
}
