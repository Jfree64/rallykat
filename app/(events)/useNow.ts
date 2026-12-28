'use client'

import { useSyncExternalStore } from 'react'

// One shared clock for every countdown on the page, aligned to the wall-clock second so
// they all tick together.
let now: number | null = null
let timer: ReturnType<typeof setTimeout> | null = null
const listeners = new Set<() => void>()

function tick() {
  now = Date.now()
  listeners.forEach((listener) => listener())
  timer = setTimeout(tick, 1000 - (now % 1000))
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (timer === null) tick()
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && timer !== null) {
      clearTimeout(timer)
      timer = null
      now = null
    }
  }
}

const getSnapshot = () => now
const getServerSnapshot = () => null

/**
 * Current time in ms, updated every second. Returns null on the server and during
 * hydration so time-dependent text can't mismatch the server HTML.
 */
export default function useNow(): number | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
