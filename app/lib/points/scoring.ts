import { DEFAULT_POINTS_RULES } from './defaultRules.ts'
import type { Bonus, Place, PointsRules, RiderResult, ScoredHeat, SeriesRules } from './types.ts'

const isPoints = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

/** The default rules, with whatever the series sets for itself. */
export function resolveRules(rules?: SeriesRules | null): PointsRules {
  const pick = (key: 'showUp' | 'perWin' | 'defaultBonus') => {
    const value = rules?.[key]
    return isPoints(value) ? value : DEFAULT_POINTS_RULES[key]
  }
  const places = (rules?.places ?? []).filter(isPoints)
  return {
    showUp: pick('showUp'),
    perWin: pick('perWin'),
    places: places.length > 0 ? places : DEFAULT_POINTS_RULES.places,
    defaultBonus: pick('defaultBonus'),
  }
}

const byRaceOrder = (a: ScoredHeat, b: ScoredHeat) =>
  a.order !== undefined && b.order !== undefined
    ? a.order - b.order
    : (a.level ?? 0) - (b.level ?? 0) || (a.round ?? 0) - (b.round ?? 0)

const ridersIn = (heat: ScoredHeat) => [...new Set(heat.players.filter(Boolean))]

/**
 * The final: the only heat of the last round. Some old races only have their first round entered,
 * so a bracket with one round doesn't have one.
 */
export function findFinal(heats: ScoredHeat[]): ScoredHeat | null {
  const levels = new Set(heats.map((heat) => heat.level ?? 0))
  const last = heats.filter((heat) => (heat.level ?? 0) === Math.max(...levels))
  return levels.size > 1 && last.length === 1 ? last[0] : null
}

/** Who came where in the final, as far as it was written down. */
export function getPlaces(final: ScoredHeat | null): Map<string, Place> {
  const places = new Map<string, Place>()
  if (!final?.winner) return places
  const riders = ridersIn(final)
  const others = riders.filter((id) => id !== final.winner)
  places.set(final.winner, 1)
  const second = others.length === 1 ? others[0] : others.find((id) => id === final.second)
  if (!second) return places
  places.set(second, 2)
  // With four or more, the heat doesn't say who was third.
  if (others.length === 2) places.set(others.find((id) => id !== second)!, 3)
  return places
}

export interface ScoreOptions {
  rules?: SeriesRules | null
  /** By player id. Added on top of the race points. */
  bonuses?: Record<string, Bonus | undefined>
}

/**
 * Works out every rider's points from a race's heats, best first. Heats without a winner haven't
 * been raced, unless they say that nobody won.
 */
export function scoreRace(heats: ScoredHeat[], { rules: seriesRules, bonuses = {} }: ScoreOptions = {}): RiderResult[] {
  const rules = resolveRules(seriesRules)
  const raced = heats.filter((heat) => heat.winner || heat.nobodyWon).sort(byRaceOrder)
  // From all the heats, so a final that's still to come isn't mistaken for the round before it.
  const final = findFinal(heats)
  const places = getPlaces(final)
  const wins = new Map<string, number>()
  const beaten = new Set<string>()

  for (const heat of raced) {
    for (const id of ridersIn(heat)) {
      if (!wins.has(id)) wins.set(id, 0)
      if (id !== heat.winner) beaten.add(id)
      // A redemption rider doesn't earn anything for progressing. The final pays for places instead.
      else if (heat !== final && !heat.redemption && !beaten.has(id)) wins.set(id, wins.get(id)! + 1)
    }
  }

  return [...wins]
    .map(([playerId, won]) => {
      const place = places.get(playerId) ?? null
      const forPlace = (place && rules.places[place - 1]) || 0
      const bonus = bonuses[playerId]
      return {
        playerId,
        points: rules.showUp + won * rules.perWin + forPlace,
        place,
        bonusPoints: bonus?.points ?? 0,
        bonusReason: bonus?.reason?.trim() || null,
      }
    })
    .sort((a, b) => (a.place ?? 9) - (b.place ?? 9) || b.points - a.points || (a.playerId < b.playerId ? -1 : 1))
}

/** What a row in `event.results` is worth. */
export const totalPoints = (result: { points?: number | null; bonusPoints?: number | null }) =>
  (isPoints(result.points) ? result.points : 0) + (isPoints(result.bonusPoints) ? result.bonusPoints : 0)
