import 'server-only'
import { createServerClient } from '@supabase/ssr'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { SUPABASE_KEY, SUPABASE_URL, isSupabaseConfigured } from './config'

// Server-side client for Server Components, Server Actions and Route Handlers.
// Create a new one per request. Returns null when Supabase isn't configured.
export async function createClient(): Promise<SupabaseClient | null> {
  if (!isSupabaseConfigured) return null
  const cookieStore = await cookies()

  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // The middleware refreshes sessions, so this is safe to ignore.
        }
      },
    },
  })
}

// Verified current user (round-trips to Supabase Auth), or null.
export async function getCurrentUser(): Promise<{ supabase: SupabaseClient; user: User } | null> {
  const supabase = await createClient()
  if (!supabase) return null
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) return null
  return { supabase, user: data.user }
}
