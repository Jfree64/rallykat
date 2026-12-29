import type { SanityHeat, SanityPlayerRef } from '../../lib/sanity'

// Works out the whole drawing from the heats alone, so the bracket is right in the first paint and
// can't drift from its lines when fonts load or the window changes size. Everything vertical is
// measured in rows: one rider's name is 1 tall.

export type BracketHeat = SanityHeat & {
  /** Player id of second place, when it was written down. Only used for the final. */
  second?: string | null
}

export type Rank = 1 | 2 | 3

export interface BracketRow {
  /** Null while the spot is open. */
  player: SanityPlayerRef | null
  won: boolean
  rank: Rank | null
  /** Middle of the row. */
  y: number
}

export interface PlacedHeat {
  key: string
  column: number
  redemption: boolean
  decided: boolean
  rows: BracketRow[]
  /** Middle of the box, and how tall it is. */
  y: number
  height: number
}

export interface Round {
  level: number
  label: string
  laps: string
  isFinal: boolean
  heats: PlacedHeat[]
}

export interface Edge {
  from: PlacedHeat
  to: PlacedHeat
  /** Null for a line that's only planned: nobody has won their way along it yet. */
  playerId: string | null
  y: number
}

export interface BracketLayout {
  rounds: Round[]
  edges: Edge[]
  height: number
  winner: SanityPlayerRef | null
  /** Middle of the winner's row in the final. */
  winnerY: number
}

export const FINAL_ROW = 1.45
const GAP = 0.55
const FINAL_LAPS = 4

const riders = (heat: SanityHeat) => (heat.players ?? []).filter(Boolean)

/** New races start out with a full set of empty heats, which isn't a bracket yet. */
export const hasBracket = (heats: SanityHeat[] | null | undefined) =>
  (heats ?? []).some((heat) => typeof heat.level === 'number' && riders(heat).length > 0)

export const playerName = (player: SanityPlayerRef) => player.nickname || player.handle || player.name

function getRows(heat: BracketHeat, isFinal: boolean): Omit<BracketRow, 'y'>[] {
  const players = heat.players ?? []
  const winnerId = heat.winner?._id
  const rows = Array.from({ length: Math.max(players.length, 2) }, (_, i) => {
    const player = players[i] ?? null
    return { player, won: Boolean(player && winnerId === player._id), rank: null as Rank | null }
  })
  if (!isFinal || !rows.some((row) => row.won)) return rows

  // Third is only certain when second was written down and three riders raced.
  const second = heat.second ?? (rows.length === 2 ? rows.find((row) => !row.won)?.player?._id : null)
  for (const row of rows) {
    if (row.won) row.rank = 1
    else if (row.player && row.player._id === second) row.rank = 2
    else if (row.player && second && rows.length === 3) row.rank = 3
  }
  return rows.sort((a, b) => (a.rank ?? 4) - (b.rank ?? 4))
}

export function layoutBracket(heats: BracketHeat[]): BracketLayout {
  const levels = [...new Set(heats.map((heat) => heat.level).filter((level) => typeof level === 'number'))].sort((a, b) => a - b)
  const atLevel = (level: number) => heats.filter((heat) => heat.level === level).sort((a, b) => (a.round ?? 0) - (b.round ?? 0))
  // Some races only have their first heats entered, so the last level isn't always a final.
  const lastHeats = atLevel(levels[levels.length - 1])
  const hasFinal = levels.length > 1 && lastHeats.length === 1
  const over = hasFinal && Boolean(lastHeats[0].winner)

  const rounds: Round[] = levels.map((level, column) => {
    const isFinal = hasFinal && column === levels.length - 1
    return {
      level,
      isFinal,
      label: isFinal ? 'Final' : `Round ${level}`,
      laps: `${isFinal ? FINAL_LAPS : level + 1} laps`,
      heats: atLevel(level)
        // Once it's over, heats nobody was in didn't happen.
        .filter((heat) => !over || riders(heat).length > 0)
        .map((heat, i) => {
          const rows = getRows(heat, isFinal)
          return {
            key: `${level}-${i}`,
            column,
            redemption: Boolean(heat.redemption),
            decided: rows.some((row) => row.won),
            rows: rows.map((row) => ({ ...row, y: 0 })),
            y: 0,
            height: rows.length * (isFinal ? FINAL_ROW : 1),
          }
        }),
    }
  })

  // Follow each rider from round to round. The lines show who really went where, redemption and all.
  const links: { from: PlacedHeat; to: PlacedHeat; playerId: string | null }[] = []
  for (const [playerId, columns] of getAppearances(rounds)) {
    columns.slice(1).forEach((next, i) => {
      links.push({ from: heatThatCounted(columns[i], playerId), to: next[0], playerId })
    })
  }
  // Before a heat has its riders, assume two heats feed each one (and everything feeds the final).
  for (const { heats: placed, isFinal } of rounds.slice(1)) {
    placed.forEach((to, i) => {
      if (to.rows.every((row) => row.player)) return
      const before = rounds[to.column - 1].heats
      const feeders = isFinal ? before : before.slice(i * 2, i * 2 + 2)
      for (const from of feeders) {
        if (!links.some((link) => link.from === from)) links.push({ from, to, playerId: null })
      }
    })
  }

  let height = 0
  for (const round of rounds) {
    // Halfway between the heats that lead here, but never on top of each other.
    let bottom = -GAP / 2
    round.heats.forEach((heat, i) => {
      const feeders = links.filter((link) => link.to === heat).map((link) => link.from.y)
      const wanted = feeders.length
        ? (Math.min(...feeders) + Math.max(...feeders)) / 2
        : round.heats[0].column === 0
          ? 0
          : ((i + 0.5) * height) / round.heats.length
      heat.y = Math.max(wanted, bottom + GAP + heat.height / 2)
      bottom = heat.y + heat.height / 2
      heat.rows.forEach((row, r) => {
        row.y = heat.y - heat.height / 2 + ((r + 0.5) * heat.height) / heat.rows.length
      })
    })
    height = Math.max(height, bottom + GAP / 2)
  }

  const winnerRow = hasFinal ? rounds[rounds.length - 1].heats[0].rows.find((row) => row.won) : undefined
  return {
    rounds,
    edges: links.map((link) => ({
      ...link,
      y: link.from.rows.find((row) => (link.playerId ? row.player?._id === link.playerId : row.won))?.y ?? link.from.y,
    })),
    height,
    winner: winnerRow?.player ?? null,
    winnerY: winnerRow?.y ?? 0,
  }
}

/** Every heat each rider was in, grouped by column. */
function getAppearances(rounds: Round[]): Map<string, PlacedHeat[][]> {
  const appearances = new Map<string, PlacedHeat[][]>()
  for (const round of rounds) {
    const inRound = new Map<string, PlacedHeat[]>()
    for (const heat of round.heats) {
      for (const { player } of heat.rows) {
        if (player) inRound.set(player._id, [...(inRound.get(player._id) ?? []), heat])
      }
    }
    for (const [playerId, heats] of inRound) appearances.set(playerId, [...(appearances.get(playerId) ?? []), heats])
  }
  return appearances
}

const didWin = (heat: PlacedHeat, playerId: string) => heat.rows.some((row) => row.won && row.player?._id === playerId)

// With redemption a rider can race twice in a round. The heat they won is what sent them on.
const heatThatCounted = (heats: PlacedHeat[], playerId: string) =>
  heats.find((heat) => didWin(heat, playerId)) ?? heats[heats.length - 1]

/** How a heat went for one rider. Null means it hasn't been decided. */
export type Outcome = 'Through' | 'Won' | 'Lost' | 'Out' | '1st' | '2nd' | '3rd' | 'Finalist' | null

const PLACES = { 1: '1st', 2: '2nd', 3: '3rd' } as const

export function getPath({ rounds }: BracketLayout, playerId: string) {
  const columns = getAppearances(rounds).get(playerId) ?? []
  const outcomes = new Map<string, Outcome>()
  let wins = 0
  let losses = 0
  let rank: Rank | null = null
  // Lost, then raced again in the same round. Where their row is in each heat.
  const redemptions: { column: number; from: number; to: number }[] = []

  columns.forEach((heats, i) => {
    const counted = heatThatCounted(heats, playerId)
    heats.forEach((heat, j) => {
      const row = heat.rows.find(({ player }) => player?._id === playerId)!
      if (row.won) wins++
      else if (heat.decided) losses++

      let outcome: Outcome = null
      if (rounds[heat.column].isFinal) {
        rank = row.rank
        outcome = row.rank ? PLACES[row.rank] : heat.decided ? 'Finalist' : null
      } else if (i < columns.length - 1 && heat === counted) outcome = 'Through'
      else if (row.won) outcome = 'Won'
      else if (heat.decided) outcome = i < columns.length - 1 || j < heats.length - 1 ? 'Lost' : 'Out'
      outcomes.set(heat.key, outcome)

      const again = heats[j + 1]?.rows.find(({ player }) => player?._id === playerId)
      if (again) redemptions.push({ column: heat.column, from: row.y, to: again.y })
    })
  })

  return { outcomes, redemptions, rank: rank as Rank | null, stats: { appearances: columns.flat().length, wins, losses } }
}
