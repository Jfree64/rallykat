import { LEGACY_SEASONS } from '../app/lib/points/legacySeasons.ts'
import type { LegacyField, LegacyPlayer, StandingsSeries } from '../app/lib/points/types.ts'

// Decides what carry-over-points.ts writes. Kept apart from the reading and writing so it can be tested.

export interface Move {
  field: LegacyField
  series: StandingsSeries
  carriedOver: { playerId: string; points: number }[]
}

export interface Plan {
  moves: Move[]
  /** Things to know, none of which stop the rest. */
  notes: string[]
  /** Reasons not to write anything. */
  problems: string[]
}

const same = (a: string | null | undefined, b: string) => a?.trim().toLowerCase() === b.trim().toLowerCase()
const list = (series: StandingsSeries[]) => series.map((one) => `"${one.name}"`).join(', ') || 'none'

/**
 * `chosen` is the series name or id given for each field. Most Wanted and Empire Fall are found by
 * name without it. Season 1 never is: its series has another name, so someone has to say which.
 */
export function planCarryOver(
  series: StandingsSeries[],
  players: LegacyPlayer[],
  chosen: { [K in LegacyField]?: string } = {},
): Plan {
  const plan: Plan = { moves: [], notes: [], problems: [] }

  for (const { field, name, seriesNames } of LEGACY_SEASONS) {
    const carriedOver = players
      .flatMap((player) => (player[field] ? [{ playerId: player._id, points: player[field]! }] : []))
      .sort((a, b) => b.points - a.points || (a.playerId < b.playerId ? -1 : 1))

    const done = series.find((one) => one.carriedFrom === field)
    if (done) {
      const typed = new Map(carriedOver.map((row) => [row.playerId, row.points]))
      const rows = done.carriedOver ?? []
      const changed = rows.length !== typed.size || rows.some((row) => typed.get(row.playerId ?? '') !== row.points)
      plan.notes.push(`${name}: already carried over to "${done.name}"${changed ? ', and corrected there since' : ''}. Leaving it alone.`)
      continue
    }
    if (carriedOver.length === 0) {
      plan.notes.push(`${name}: nobody has points in ${field}, so there's nothing to move.`)
      continue
    }

    const pick = chosen[field]
    const guesses = series.filter((one) => seriesNames.some((guess) => same(one.name, guess)))
    if (!pick && field === 'score') {
      plan.notes.push(
        `${name}: not moved. Say which series it was with --season-1 "<name>"${guesses.length === 1 ? ` (probably "${guesses[0].name}")` : ''}. Until then the site keeps reading the old field.`,
      )
      continue
    }
    const matches = pick ? series.filter((one) => one._id === pick || same(one.name, pick)) : guesses
    if (matches.length !== 1) {
      plan.problems.push(
        `${name}: ${matches.length ? 'more than one series matches' : `no series called "${pick ?? seriesNames.join('" or "')}"`}. The series are: ${list(series)}.`,
      )
      continue
    }

    const [target] = matches
    const withResults = (target.races ?? []).filter((race) => race?.results?.length)
    if (target.carriedFrom || target.carriedOver?.length) {
      plan.problems.push(`${name}: "${target.name}" already has carried-over points from somewhere else.`)
    } else if (withResults.length > 0) {
      plan.problems.push(`${name}: ${withResults.length} of the races in "${target.name}" have results, which would count twice.`)
    } else if (plan.moves.some((move) => move.series._id === target._id)) {
      plan.problems.push(`${name}: "${target.name}" is already getting another season's points.`)
    } else {
      plan.moves.push({ field, series: target, carriedOver })
    }
  }
  return plan
}

/** What the series look like once the plan is carried out. */
export const applyPlan = (series: StandingsSeries[], { moves }: Plan): StandingsSeries[] =>
  series.map((one) => {
    const move = moves.find((candidate) => candidate.series._id === one._id)
    return move ? { ...one, carriedFrom: move.field, carriedOver: move.carriedOver } : one
  })
