// Only allow same-origin relative paths for post-auth redirects (blocks
// open redirects like "//evil.com" or "https://evil.com").
export function safeNextPath(next: string | null | undefined, fallback = '/account'): string {
  if (!next) return fallback
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback
  try {
    const url = new URL(next, 'http://localhost')
    if (url.origin !== 'http://localhost') return fallback
    // Dot segments can collapse to "//" (e.g. "/.//evil.com"), which a
    // browser would read as a protocol-relative URL.
    if (url.pathname.startsWith('//') || url.pathname.startsWith('/\\')) return fallback
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return fallback
  }
}
