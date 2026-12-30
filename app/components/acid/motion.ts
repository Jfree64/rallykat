import { useSyncExternalStore } from 'react'

// Everything that moves by itself asks here first. It holds still when the visitor's system asks for
// less motion, or once they've pressed Pause on the homepage.

const STORAGE_KEY = 'motion'

let paused: boolean | null = null
let reduced: MediaQueryList | null = null
const listeners = new Set<() => void>()

const reducedMotion = () => (reduced ??= window.matchMedia('(prefers-reduced-motion: reduce)'))

function isPaused(): boolean {
  if (paused === null) {
    try {
      paused = localStorage.getItem(STORAGE_KEY) === 'paused'
    } catch {
      paused = false // Storage is blocked.
    }
  }
  return paused
}

export function setPaused(value: boolean) {
  paused = value
  try {
    if (value) localStorage.setItem(STORAGE_KEY, 'paused')
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Still pauses, just isn't remembered.
  }
  listeners.forEach((listener) => listener())
}

export const isStill = () => reducedMotion().matches || isPaused()

export function onStillChange(listener: () => void) {
  listeners.add(listener)
  reducedMotion().addEventListener('change', listener)
  return () => {
    listeners.delete(listener)
    reducedMotion().removeEventListener('change', listener)
  }
}

/** True on the server, which can't know. */
export const useStill = () => useSyncExternalStore(onStillChange, isStill, () => true)

/** Only what the button was set to, so it can say "Pause" or "Play". */
export const usePaused = () => useSyncExternalStore(onStillChange, isPaused, () => false)
