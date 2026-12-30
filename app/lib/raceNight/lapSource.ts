import type { LapEvent, RiderId } from './types.ts'

/**
 * Anything that can report "this rider just crossed the line". The app only
 * listens to this, so a timing system can replace or join the buttons later:
 * implement subscribe() and send each crossing with the time it happened.
 */
export interface LapSource {
  /** Returns a function that stops listening. */
  subscribe(listener: (event: LapEvent) => void): () => void
}

export interface TapLapSource extends LapSource {
  tap(riderId: RiderId): void
}

export function createTapSource(now: () => number = Date.now): TapLapSource {
  const listeners = new Set<(event: LapEvent) => void>()
  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    tap(riderId) {
      const event: LapEvent = { riderId, at: now(), source: 'tap' }
      listeners.forEach((listener) => listener(event))
    },
  }
}
