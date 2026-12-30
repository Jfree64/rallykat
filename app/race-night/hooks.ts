'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'

/** Keeps the screen on while `active`. Browsers drop the lock when hidden, so take it again. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let stopped = false
    const take = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const next = await navigator.wakeLock.request('screen')
        if (stopped) void next.release()
        else lock = next
      } catch {
        // Refused, usually by low power mode. The clock is right either way.
      }
    }
    void take()
    document.addEventListener('visibilitychange', take)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', take)
      void lock?.release()
    }
  }, [active])
}

/** The current time, redrawn often enough for a clock. Never used to measure anything. */
export function useClock(active: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const timer = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(timer)
  }, [active])
  return now
}

const GUARD_MS = 500

/**
 * Ignores taps for a moment after the screen changes by itself. The second half
 * of a double tap would otherwise press whatever appeared under the thumb: a
 * tab, the other rider, or Start for the next heat. Returns a handler for the
 * wrapper around everything that changes.
 */
export function useTapGuard(screen: string, active = true): (event: MouseEvent) => void {
  const until = useRef(0)
  const previous = useRef(screen)
  useLayoutEffect(() => {
    if (previous.current === screen) return
    previous.current = screen
    if (active) until.current = performance.now() + GUARD_MS
  }, [screen, active])
  return useCallback((event) => {
    // Keyboard and screen reader presses have no click count, and don't bounce.
    if (event.detail === 0 || performance.now() >= until.current) return
    event.preventDefault()
    event.stopPropagation()
  }, [])
}

/** Moves keyboard and screen reader focus to a screen's heading when the screen changes. */
export function useFocusOnChange<T extends HTMLElement>(key: string) {
  const ref = useRef<T>(null)
  const previous = useRef(key)
  useEffect(() => {
    if (previous.current === key) return
    previous.current = key
    ref.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [key])
  return ref
}

/** Installs the worker that lets the app open with no signal, and tells it what to keep. */
export function useOfflineCopy() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return
    let stopped = false
    const start = async () => {
      try {
        await navigator.serviceWorker.register('/race-night/sw.js', { scope: '/race-night' })
        const { active } = await navigator.serviceWorker.ready
        const files = performance
          .getEntriesByType('resource')
          .map((entry) => new URL(entry.name))
          .filter((url) => url.origin === location.origin && url.pathname.startsWith('/_next/static/'))
          .map((url) => url.pathname + url.search)
        if (!stopped) active?.postMessage({ type: 'loaded', files: [...new Set(files)] })
      } catch {
        // Private browsing can refuse. The app still works while the page stays open.
      }
    }
    // After load, so fonts and styles are on the list too.
    if (document.readyState === 'complete') void start()
    else window.addEventListener('load', start, { once: true })
    return () => {
      stopped = true
      window.removeEventListener('load', start)
    }
  }, [])
}
