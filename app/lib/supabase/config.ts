// Supabase is optional at build time: if these aren't set, the site still
// builds and runs, and account features render a "not configured" state.
// Blank values (as in .env.example) count as unset, so the key falls through
// to the legacy anon key. Read each var by its full name so Next inlines it.
function envValue(value: string | undefined): string {
  return value?.trim() ?? ''
}

export const SUPABASE_URL = envValue(process.env.NEXT_PUBLIC_SUPABASE_URL).replace(/\/+$/, '')
export const SUPABASE_KEY =
  envValue(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) || envValue(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY)

// Comma-separated list of enabled OAuth providers, e.g. "google,apple".
// Each must also be enabled in the Supabase dashboard.
export const OAUTH_PROVIDERS = (process.env.NEXT_PUBLIC_SUPABASE_OAUTH_PROVIDERS ?? '')
  .split(',')
  .map((p) => p.trim().toLowerCase())
  .filter(Boolean)
