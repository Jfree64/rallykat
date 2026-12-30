import { scoreRace } from '../points/scoring.ts'
import type { RiderResult, ScoredHeat } from '../points/types.ts'
import type { Heat, Night, RiderId } from './types.ts'

// Turns a night into what the points module scores. The rules themselves are in ../points.

const ridersIn = (heat: Heat) => heat.slots.flatMap((slot) => (slot.rider ? [slot.rider] : []))

/**
 * Whether a heat is a redemption heat, where a win isn't worth anything. Filling in for someone
 * who dropped out doesn't make it one: their opponent would lose the point for beating them.
 */
export const isRedemptionHeat = (heat: Heat) => heat.slots.some((slot) => slot.redemption && slot.dropped.length === 0)

/**
 * Only riders who were there. A no-show is listed in the published heat, but doesn't get the
 * point for showing up.
 */
export const toScoredHeats = (heats: Heat[]): ScoredHeat[] =>
  heats.map((heat) => ({
    level: heat.level,
    round: heat.round,
    redemption: isRedemptionHeat(heat),
    players: ridersIn(heat),
    winner: heat.result?.winner ?? null,
    second: heat.result?.second ?? null,
    nobodyWon: Boolean(heat.result && !heat.result.winner),
    ...(heat.result && { order: heat.result.seq }),
  }))

type Scored = Pick<Night, 'heats' | 'rules' | 'bonuses' | 'corrections'>

/**
 * Everyone's points so far, best first, with bonuses and corrections. Riders who haven't raced are
 * left out, unless the organizer gave them something.
 */
export function nightResults({ heats, rules, bonuses, corrections }: Scored): RiderResult[] {
  const scored = scoreRace(toScoredHeats(heats), { rules, bonuses })
  const raced = new Set(scored.map((result) => result.playerId))
  const others = [...new Set([...Object.keys(bonuses), ...Object.keys(corrections)])]
    .filter((id) => !raced.has(id))
    .map((playerId): RiderResult => ({
      playerId,
      points: 0,
      place: null,
      bonusPoints: bonuses[playerId]?.points ?? 0,
      bonusReason: bonuses[playerId]?.reason?.trim() || null,
    }))
  return [...scored, ...others].map((result) => ({
    ...result,
    points: corrections[result.playerId] ?? result.points,
  }))
}

export interface Journey {
  /** The first round they lost in. Null while they haven't. */
  outLevel: number | null
  /** How many times they were brought back. */
  redeemed: number
}

/** How a rider's night has gone, to show next to their points. */
export function journeyOf(heats: Heat[], rider: RiderId): Journey {
  let outLevel: number | null = null
  let redeemed = 0
  for (const heat of heats) {
    const slot = heat.slots.find((one) => one.rider === rider)
    if (slot?.redemption) redeemed++
    const lost = slot ? heat.result && heat.result.winner !== rider : heat.slots.some((one) => one.dropped.includes(rider))
    if (lost && (outLevel === null || heat.level < outLevel)) outLevel = heat.level
  }
  return { outLevel, redeemed }
}
