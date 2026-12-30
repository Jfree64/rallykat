import type { RiderResult } from '../points/types.ts'
import { isRedemptionHeat } from './results.ts'
import { standingOf } from './timing.ts'
import { heatRiders } from './night.ts'
import type { Heat, Night, RiderId } from './types.ts'

// Turns a night into the `heats` and `results` the public site reads, and
// compares them with what's online.

export interface SanityRef {
  _type: 'reference'
  _ref: string
  _key?: string
}

export interface SanityHeatTime {
  _key: string
  _type: 'heatTime'
  player: SanityRef
  totalMs?: number
  lapsMs: number[]
}

export interface SanityHeatDoc {
  _key: string
  _type: 'heat'
  level: number
  round: number
  players: SanityRef[]
  winner?: SanityRef
  second?: SanityRef
  redemption: boolean
  times?: SanityHeatTime[]
}

export interface SanityResultDoc {
  _key: string
  _type: 'raceResult'
  player: SanityRef
  points: number
  place?: number
  bonusPoints?: number
  bonusReason?: string
}

const ref = (id: RiderId): SanityRef => ({ _type: 'reference', _ref: id })

/** Finishing order of a decided final, 1st first. */
function finalOrder(final: Heat): RiderId[] {
  const { winner, second } = final.result!
  const rest = heatRiders(final).filter((id) => id !== winner && id !== second)
  return [winner, second, ...rest].filter((id): id is RiderId => id !== null)
}

/** Riders in the order to publish them. */
function publishedRiders(heat: Heat): RiderId[] {
  // The site's bracket reads 2nd and 3rd in a final from the list order.
  if (heat.slots.length === 3 && heat.result) return finalOrder(heat)
  // Keep the absent rider on a walkover, so both riders' records show it.
  if (heat.result?.walkover) {
    return [...new Set(heat.slots.flatMap((s) => s.rider ?? s.dropped.at(-1) ?? []))]
  }
  return heatRiders(heat)
}

export function toSanityHeats(night: Pick<Night, 'heats'>): SanityHeatDoc[] {
  return night.heats.map((heat) => {
    const { run, result } = heat
    const doc: SanityHeatDoc = {
      _key: heat.id,
      _type: 'heat',
      level: heat.level,
      round: heat.round,
      players: publishedRiders(heat).map((id) => ({ ...ref(id), _key: `${heat.id}-${id}` })),
      redemption: isRedemptionHeat(heat),
    }
    if (result?.winner) doc.winner = ref(result.winner)
    if (result?.second) doc.second = ref(result.second)
    if (result && run) {
      const times = heatRiders(heat)
        .map((id) => standingOf(run, id, heat.laps))
        .filter((s) => s.laps > 0)
        .map((s): SanityHeatTime => ({
          _key: `${heat.id}-${s.riderId}`,
          _type: 'heatTime',
          player: ref(s.riderId),
          ...(s.finishMs !== null && !s.dnf ? { totalMs: s.finishMs } : {}),
          lapsMs: s.splits,
        }))
      if (times.length) doc.times = times
    }
    return doc
  })
}

export const toSanityResults = (results: RiderResult[]): SanityResultDoc[] =>
  results.map(({ playerId, points, place, bonusPoints, bonusReason }) => ({
    _key: `result-${playerId}`,
    _type: 'raceResult',
    player: ref(playerId),
    points,
    ...(place && { place }),
    ...(bonusPoints && { bonusPoints }),
    ...(bonusPoints && bonusReason && { bonusReason }),
  }))

/** Heats as they come back from Sanity, possibly typed by hand and incomplete. */
export type LooseHeat = {
  level?: number | null
  round?: number | null
  players?: ({ _ref?: string } | null)[] | null
  winner?: { _ref?: string } | null
  second?: { _ref?: string } | null
  redemption?: boolean | null
} | null

export type LooseResult = {
  player?: { _ref?: string } | null
  points?: number | null
  place?: number | null
  bonusPoints?: number | null
  bonusReason?: string | null
} | null

/**
 * Identifies the results on an event: its heats, and its points once they're in. '' means nothing has been entered:
 * new events start with 22 empty heats, which are safe to replace.
 */
export function raceFingerprint(heats: LooseHeat[] | null | undefined, results?: LooseResult[] | null): string {
  const rows: unknown[][] = (heats ?? []).flatMap((heat) => {
    if (!heat) return []
    const players = (heat.players ?? []).flatMap((p) => p?._ref ?? [])
    const winner = heat.winner?._ref ?? ''
    if (!players.length && !winner) return []
    return [[heat.level ?? 0, heat.round ?? 0, players, winner, heat.second?._ref ?? '', Boolean(heat.redemption)]]
  })
  for (const row of results ?? []) {
    if (row) rows.push([row.player?._ref ?? '', row.points ?? 0, row.place ?? 0, row.bonusPoints ?? 0, row.bonusReason ?? ''])
  }
  return rows.length ? hash(JSON.stringify(rows)) : ''
}

export const decidedCount = (heats: LooseHeat[] | null | undefined) =>
  (heats ?? []).filter((heat) => heat?.winner?._ref).length

/** cyrb53: short, stable and the same in the browser and on the server. Not for security. */
export function hash(text: string): string {
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    a = Math.imul(a ^ code, 2654435761)
    b = Math.imul(b ^ code, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}
