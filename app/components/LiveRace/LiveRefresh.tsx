'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { isLiveWindow } from '../../lib/raceNight/live'

const POLL_MS = 10_000
// The page reads through Sanity's CDN, which can be a few seconds behind. When
// a refresh still shows the old results, ask again sooner, but not forever.
const CATCH_UP_MS = 4_000
const MAX_TRIES = 8

export default function LiveRefresh({ slug, startsAt, shown }: { slug: string; startsAt: number; shown: string }) {
  const router = useRouter()
  const shownRef = useRef(shown)
  useEffect(() => {
    shownRef.current = shown
  }, [shown])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false
    let latest = ''
    let tries = 0

    const check = async () => {
      clearTimeout(timer)
      let wait = POLL_MS
      if (document.visibilityState === 'visible' && isLiveWindow(startsAt, Date.now())) {
        try {
          const response = await fetch(`/api/race-live?slug=${encodeURIComponent(slug)}`)
          const results = response.ok ? ((await response.json()) as { results: string | null }).results : null
          if (stopped) return
          if (results && results !== latest) {
            latest = results
            tries = 0
          }
          if (results && results !== shownRef.current && tries < MAX_TRIES) {
            tries++
            wait = CATCH_UP_MS
            router.refresh()
          }
        } catch {
          // Offline: the next check will tell.
        }
      }
      if (stopped) return
      clearTimeout(timer)
      timer = setTimeout(check, wait)
    }

    const onVisible = () => {
      if (document.visibilityState === 'visible') void check()
    }
    timer = setTimeout(check, POLL_MS)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [router, slug, startsAt])

  return null
}
