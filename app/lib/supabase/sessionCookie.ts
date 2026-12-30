// @supabase/ssr keeps the session in `sb-<ref>-auth-token` (chunked as `.0`, `.1`, …).
const AUTH_COOKIE = /(?:^|;\s*)sb-[^=]+-auth-token(?:\.\d+)?=/

/** In the browser: whether someone looks signed in, without loading supabase-js. The server does the real check. */
export const hasSessionCookie = () => AUTH_COOKIE.test(document.cookie)
