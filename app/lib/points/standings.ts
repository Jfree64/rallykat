import { LEGACY_SEASONS } from './legacySeasons.ts'
import { totalPoints } from './scoring.ts'
import type { LegacyPlayer, SeasonPoints, SeasonStandings, Standing, Standings, StandingsSeries } from './types.ts'

// Totals are always added up from the races and never stored, so a corrected result is right
// everywhere at once.

/** The all-time board's address, which no series can have. */
export const ALL_TIME = 'all-time'

type Totals = Map<string, number>

const add = (totals: Totals, playerId: string | null | undefined, points: number) => {
  if (playerId) totals.set(playerId, (totals.get(playerId) ?? 0) + points)
}

function rank(totals: Totals): Standing[] {
  const scores = [...new Set([...totals.values()].filter((points) => points > 0))].sort((a, b) => b - a)
  const ranks = new Map(scores.map((points, i) => [points, i + 1]))
  return [...totals]
    .filter(([, points]) => points > 0)
    .map(([playerId, points]) => ({ playerId, points, rank: ranks.get(points)! }))
    .sort((a, b) => a.rank - b.rank || (a.playerId < b.playerId ? -1 : 1))
}

const sameName = (a: string | null, b: string) => a?.trim().toLowerCase() === b.toLowerCase()

const legacySeasonNamed = (series: string | null) =>
  LEGACY_SEASONS.find(({ seriesNames }) => seriesNames.some((name) => sameName(series, name)))

/**
 * Whether a season's totals are the ones typed in by hand. They already include every race, so its
 * races can't have results too, or their points would count twice.
 */
export const hasTypedTotals = (series: Pick<StandingsSeries, 'name' | 'carriedFrom'> | null | undefined): boolean =>
  Boolean(series && (series.carriedFrom || legacySeasonNamed(series.name)))

function addUp(series: StandingsSeries): Totals {
  const totals: Totals = new Map()
  for (const row of series.carriedOver ?? []) add(totals, row?.playerId, row?.points ?? 0)
  if (!hasTypedTotals(series)) {
    // A race listed twice still counts once.
    const races = new Map((series.races ?? []).flatMap((race) => (race ? [[race._id, race]] : [])))
    for (const race of races.values()) {
      for (const result of race.results ?? []) if (result) add(totals, result.playerId, totalPoints(result))
    }
  }
  return totals
}

/**
 * Standings for every season and all of them together. Until an old season's totals have been
 * carried over to a series, they're read from the player's old field.
 */
export function buildStandings(series: StandingsSeries[], players: LegacyPlayer[] = []): Standings {
  const seasons: (SeasonStandings & { totals: Totals })[] = []
  // Totals typed straight into a series count as moved too, even if nobody said where they're from.
  const moved = new Set(
    series.flatMap((one) => one.carriedFrom ?? (one.carriedOver?.length ? (legacySeasonNamed(one.name)?.field ?? []) : [])),
  )
  const taken = new Set<string>([ALL_TIME])
  const push = (season: Omit<SeasonStandings, 'riders'>, totals: Totals) => {
    const riders = rank(totals)
    if (riders.length === 0) return false
    // Two series with the same slug still need an address each.
    const key = taken.has(season.key) ? (season.seriesId ?? `old-${season.key}`) : season.key
    taken.add(key)
    seasons.push({ ...season, key, riders, totals })
    return true
  }

  let legacyOnly = moved.size === 0
  for (const one of series) {
    const { _id, name, slug } = one
    // A series someone forgot to date starts with its first race.
    const startDate = one.startDate || ((one.races ?? []).flatMap((race) => race?.date || []).sort()[0] ?? null)
    if (push({ key: slug || _id, seriesId: _id, name: name || 'Untitled series', startDate }, addUp(one))) legacyOnly = false
  }
  for (const { field, key, name, startDate } of LEGACY_SEASONS) {
    if (moved.has(field)) continue
    push({ key, seriesId: null, name, startDate }, new Map(players.map((player) => [player._id, player[field] ?? 0])))
  }

  const time = (date: string | null) => {
    const value = Date.parse(date ?? '')
    return Number.isFinite(value) ? value : -Infinity
  }
  // Sorting is stable, so seasons without a date keep the order they came in.
  seasons.sort((a, b) => {
    const [first, second] = [time(a.startDate), time(b.startDate)]
    return first === second ? 0 : second > first ? 1 : -1
  })

  const career: Totals = new Map()
  for (const { totals } of seasons) for (const [playerId, points] of totals) add(career, playerId, points)

  return {
    seasons: seasons.map(({ key, seriesId, name, startDate, riders }) => ({ key, seriesId, name, startDate, riders })),
    career: rank(career),
    legacyOnly,
  }
}

/** One rider's seasons, newest first. */
export function getSeasonPoints({ seasons, legacyOnly }: Standings, playerId: string): SeasonPoints[] {
  return seasons.flatMap(({ key, name, riders }) => {
    const standing = riders.find((rider) => rider.playerId === playerId)
    if (!standing) return []
    // Only Most Wanted had a rank before the seasons moved to series.
    const ranked = !legacyOnly || key === LEGACY_SEASONS[0].key
    return [{ key, name, points: standing.points, rank: ranked ? standing.rank : null }]
  })
}

/**
 * Sorts by this season's points, then last season's and so on, then by name. That's what puts tied
 * riders in order.
 */
export function comparePlayers(standings: Standings) {
  const points = standings.seasons.map(({ riders }) => new Map(riders.map((rider) => [rider.playerId, rider.points])))
  return (a: { _id: string; name: string | null }, b: { _id: string; name: string | null }) => {
    for (const season of points) {
      const difference = (season.get(b._id) ?? 0) - (season.get(a._id) ?? 0)
      if (difference) return difference
    }
    const [first, second] = [a, b].map(({ name }) => (name ?? '').toLowerCase())
    return first < second ? -1 : first > second ? 1 : 0
  }
}
