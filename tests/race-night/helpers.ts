import {
  addRider, confirmHeat, createNight, fillWithRedemption, heatRiders, nextHeat, openPlaces, redemptionPool, setDraw,
  setRun, startRacing,
} from '../../app/lib/raceNight/night.ts'
import type { Heat, Night, RiderId } from '../../app/lib/raceNight/types.ts'

/** Small seeded generator, so a failing random night can be replayed. */
export function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const ids = (count: number) => Array.from({ length: count }, (_, i) => `p${String(i + 1).padStart(2, '0')}`)

export const rider = (id: RiderId) => ({ id, name: `Rider ${id}`, nickname: null, emoji: null, color: null })

export const started = (count: number) => startedWith(ids(count))

/** Heat 1 is the first two in the draw, and so on. */
export function startedWith(draw: RiderId[]): Night {
  let night = createNight('event1', { id: 'event1', name: 'Test', date: null, emoji: null, slug: null, series: null, typedTotals: false }, 1000)
  for (const id of draw) night = addRider(night, rider(id))
  return startRacing(setDraw(night, draw))
}

/** Fills any open places with the suggested redemption rider. */
export function fillOpen(night: Night, heat: Heat, pick = (pool: RiderId[]) => pool[0]): Night {
  for (const place of openPlaces(night, heat)) {
    const pool = redemptionPool(night, heat.id)
    if (pool.length) night = fillWithRedemption(night, heat.id, place, pick(pool))
  }
  return night
}

export const getHeat = (night: Night, id: string) => night.heats.find((h) => h.id === id)!

/** Runs one heat with a made-up but valid set of laps. */
export function race(night: Night, id: string, winner?: RiderId | null, second?: RiderId): Night {
  night = fillOpen(night, getHeat(night, id))
  const heat = getHeat(night, id)
  const riders = heatRiders(heat)
  const first = winner === undefined ? riders[0] : winner
  const order = [first, ...riders.filter((r) => r !== first)]
  const startedAt = 1_000_000 + night.seq * 100_000
  const laps = Array.from({ length: heat.laps }, (_, lap) =>
    order.flatMap((r, i) =>
      r ? [{ riderId: r, at: startedAt + (lap + 1) * 10_000 + i * 700, source: 'tap' as const }] : [],
    ),
  ).flat()
  if (riders.length > 1) night = setRun(night, id, { startedAt, laps, dnf: [], endedAt: null })
  const runnerUp = riders.length === 3 ? (second ?? riders.find((r) => r !== first)) : null
  return confirmHeat(night, id, { winner: first, second: runnerUp }, startedAt + 90_000)
}

/** Runs the whole night in order. `pickWinner` defaults to the first rider listed. */
export function raceAll(night: Night, pickWinner?: (heat: Heat) => RiderId): Night {
  for (let heat = nextHeat(night); heat; heat = nextHeat(night)) {
    night = fillOpen(night, heat)
    heat = getHeat(night, heat.id)
    night = race(night, heat.id, pickWinner?.(heat))
  }
  return night
}
