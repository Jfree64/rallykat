import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js'
import { SUPABASE_KEY, SUPABASE_URL, isSupabaseConfigured } from './config'

// Session-less client for reading public data (e.g. profiles) on the server
// without touching cookies, so pages can stay static / ISR-cached.
export function createPublicClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null
  return createSupabaseClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}
