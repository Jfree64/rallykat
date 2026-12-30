'use client'

import { useEffect, useState } from 'react'
import { isSupabaseConfigured } from '../../lib/supabase/config'
import { hasSessionCookie } from '../../lib/supabase/sessionCookie'

/**
 * Whether the signed-in rider is looking at their own page. Runs in the browser because these pages
 * are cached and shared by everyone. It only decides what to show; /account does the real check.
 */
export function useIsOwner(profileId: string | null): boolean {
  const [isOwner, setIsOwner] = useState(false)

  useEffect(() => {
    setIsOwner(false)
    if (!profileId || !isSupabaseConfigured || !hasSessionCookie()) return
    let cancelled = false
    import('../../lib/supabase/client')
      .then(({ createClient }) => createClient()?.auth.getSession())
      .then((result) => {
        if (!cancelled) setIsOwner(result?.data.session?.user.id === profileId)
      })
      .catch(() => {}) // Offline or an unreadable session: just no edit link.
    return () => {
      cancelled = true
    }
  }, [profileId])

  return isOwner
}
