import type { Heat, Night, PointsTable, RiderId } from './types'

export interface RiderPoints {
  rider: RiderId
  /** Null while they're still racing for a place. */
  points: number | null
  /** The round they first went out in. Null while still in, or if they never lost before the final. */
  outLevel: number | null
  /** 1, 2 or 3 in the final, redeemed or not. */
  place: number | null
  /** How many times they were brought back. */
  redeemed: number
}

const ridersIn = (heat: Heat) => heat.slots.flatMap((slot) => (slot.rider ? [slot.rider] : []))

/** Finishing order of a decided final, 1st first. */
export function finalOrder(final: Heat): RiderId[] {
  if (!final.result?.winner) return []
  const { winner, second } = final.result
  const rest = ridersIn(final).filter((id) => id !== winner && id !== second)
  return [winner, ...(second ? [second] : []), ...rest]
}

/**
 * Points lock at a rider's first loss of the night. Going out in round N is
 * worth rounds[N-1]. Only riders who reach the final without losing score its
 * places. Redemption never adds anything, whatever a redeemed rider goes on to do.
 */
export function pointsFor(night: Pick<Night, 'riders' | 'heats' | 'points'>): RiderPoints[] {
  const { heats, points: table } = night
  const final = heats.at(-1)
  const order = final ? finalOrder(final) : []

  return night.riders.map(({ id }) => {
    const levels: number[] = []
    let redeemed = 0
    let raced = false
    for (const heat of heats) {
      // Dropping out before a heat counts as going out in it.
      if (heat.slots.some((s) => s.dropped.includes(id))) levels.push(heat.level)
      const slot = heat.slots.find((s) => s.rider === id)
      if (!slot) continue
      if (slot.redemption) redeemed++
      if (!heat.result) continue
      raced = true
      if (heat.result.winner !== id) levels.push(heat.level)
    }

    const place = order.indexOf(id) + 1 || null
    const outLevel = levels.length ? Math.min(...levels) : null

    let points: number | null = null
    if (outLevel !== null && outLevel < (final?.level ?? Infinity)) {
      // A no-show who never raced or advanced gets nothing.
      points = raced ? roundPoints(table, outLevel) : 0
    } else if (place) {
      points = table.final[place - 1] ?? 0
    } else if (outLevel !== null && final) {
      // Reached the final but couldn't start: last place in it.
      points = table.final[final.slots.length - 1] ?? 0
    }
    return { rider: id, points, outLevel, place, redeemed }
  })
}

const roundPoints = (table: PointsTable, level: number) => table.rounds[level - 1] ?? table.rounds.at(-1) ?? 0

/** What to add to each season total so it matches `wanted`, given what was added before. */
export function pointsDelta(
  wanted: { rider: RiderId; points: number }[],
  applied: { rider: RiderId; points: number }[],
): { rider: RiderId; delta: number }[] {
  const deltas = new Map<RiderId, number>()
  for (const { rider, points } of wanted) deltas.set(rider, (deltas.get(rider) ?? 0) + points)
  for (const { rider, points } of applied) deltas.set(rider, (deltas.get(rider) ?? 0) - points)
  return [...deltas].filter(([, delta]) => delta !== 0).map(([rider, delta]) => ({ rider, delta }))
}
