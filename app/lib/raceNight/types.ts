import type { Bonus, PointsRules } from '../points/types.ts'

// Shapes shared by the organizer app, the server routes and the tests.
// Everything in this folder except server/ is plain TypeScript with no framework imports.

export type RiderId = string

export interface Rider {
  id: RiderId
  name: string
  nickname: string | null
  emoji: string | null
  color: string | null
  /** Added at the start line, so the player document still has to be created. */
  isNew?: boolean
}

export interface LapEvent {
  riderId: RiderId
  /** Epoch ms. */
  at: number
  /** Where the lap came from. A timing system would add its own value here. */
  source: 'tap' | 'timing'
}

export interface HeatRun {
  startedAt: number
  laps: LapEvent[]
  dnf: RiderId[]
  /** Set only when the organizer ends the heat early. */
  endedAt: number | null
}

export interface HeatResult {
  /** Null when nobody finished: the place in the next round goes to redemption. */
  winner: RiderId | null
  /** Three-up heats only. */
  second: RiderId | null
  /** Only one rider was there, so there was nothing to race. */
  walkover: boolean
  /** Order the heats were decided in, which decides who was out when. */
  seq: number
  confirmedAt: number
}

export interface Slot {
  rider: RiderId | null
  /** The heat whose winner lands here. Null in round 1. */
  from: string | null
  /** Filled by a rider who was already out. */
  redemption: boolean
  /** Riders who held this place and dropped out before the heat ran. */
  dropped: RiderId[]
}

export interface Heat {
  /** "r1h01": stable, so it doubles as the Sanity array key. */
  id: string
  level: number
  round: number
  laps: number
  slots: Slot[]
  run: HeatRun | null
  result: HeatResult | null
}

export type Phase = 'register' | 'draw' | 'racing'

export interface NightEvent {
  id: string
  name: string
  date: string | null
  emoji: string | null
  slug: string | null
  series: string | null
  /** The series' totals were typed in by hand, so its races don't get results. */
  typedTotals: boolean
}

export interface Night {
  schema: 1
  id: string
  /** Null on a practice night, which never syncs. */
  event: NightEvent | null
  phase: Phase
  riders: Rider[]
  /** Round 1 order: places 1 and 2 race heat 1, 3 and 4 race heat 2, and so on. */
  draw: RiderId[]
  heats: Heat[]
  /** Gone for the night, so never offered for redemption. */
  withdrawn: RiderId[]
  /** How the series scores its races. */
  rules: PointsRules
  bonuses: Record<RiderId, Bonus>
  /** Race points the organizer set by hand, instead of the ones worked out from the heats. */
  corrections: Record<RiderId, number>
  seq: number
  /** Goes up on every saved change, so stale copies can be spotted. */
  version: number
  updatedAt: number
}

/** A problem the organizer can act on. The message is shown as is. */
export class RaceError extends Error {}
