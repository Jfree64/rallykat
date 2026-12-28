import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import { SUPABASE_KEY, SUPABASE_URL, isSupabaseConfigured } from './config'

let browserClient: SupabaseClient | null = null

// Browser-side client (singleton). Returns null when Supabase isn't configured.
export function createClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null
  if (!browserClient) {
    browserClient = createBrowserClient(SUPABASE_URL, SUPABASE_KEY)
  }
  return browserClient
}
