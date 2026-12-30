import { lapsForLevel } from './config.ts'
import { RaceError, type Heat, type RiderId, type Slot } from './types.ts'

export const MIN_RIDERS = 4
export const MAX_RIDERS = 24

/** Bracket sizes and their heats per round. 6, 12 and 24 end in a three-up final. */
const BRACKETS: Record<number, number[]> = {
  4: [2, 1],
  6: [3, 1],
  8: [4, 2, 1],
  12: [6, 3, 1],
  16: [8, 4, 2, 1],
  24: [12, 6, 3, 1],
}

export interface BracketPlan {
  riders: number
  size: number
  heatsPerRound: number[]
  finalSize: 2 | 3
  /** Round 1 places left for redemption. */
  redemption: number
  totalHeats: number
}

/** The smallest bracket that fits, or null when there are too few or too many riders. */
export function planBracket(riders: number): BracketPlan | null {
  if (!Number.isInteger(riders) || riders < MIN_RIDERS) return null
  const size = Object.keys(BRACKETS)
    .map(Number)
    .sort((a, b) => a - b)
    .find((n) => n >= riders)
  if (!size) return null
  const heatsPerRound = BRACKETS[size]
  return {
    riders,
    size,
    heatsPerRound,
    finalSize: heatsPerRound.at(-2) === 3 ? 3 : 2,
    redemption: size - riders,
    totalHeats: heatsPerRound.reduce((sum, n) => sum + n, 0),
  }
}

/** Why a night can't start with this many riders, or null if it can. */
export function riderCountProblem(riders: number): string | null {
  if (riders < MIN_RIDERS) {
    const missing = MIN_RIDERS - riders
    return `Add ${missing} more rider${missing === 1 ? '' : 's'}. A bracket needs at least ${MIN_RIDERS}.`
  }
  if (riders > MAX_RIDERS) {
    return `${riders} riders is too many. The biggest bracket is ${MAX_RIDERS}, so remove ${riders - MAX_RIDERS}.`
  }
  return null
}

export const heatId = (level: number, round: number) => `r${level}h${String(round).padStart(2, '0')}`

const emptySlot = (from: string | null = null): Slot => ({ rider: null, from, redemption: false, dropped: [] })

/**
 * Builds every heat. The draw fills round 1 from the top, so full heats run
 * first and there are eliminated riders to pick from by the time a heat needs
 * redemption. With an odd count, the last rider drawn races a redemption rider.
 */
export function buildHeats(draw: RiderId[]): Heat[] {
  const plan = planBracket(draw.length)
  if (!plan) throw new RaceError(riderCountProblem(draw.length) ?? 'That number of riders doesn’t fit a bracket.')

  const { heatsPerRound, finalSize } = plan
  return heatsPerRound.flatMap((count, index) => {
    const level = index + 1
    const isFinal = level === heatsPerRound.length
    const size = isFinal ? finalSize : 2
    return Array.from({ length: count }, (_, i): Heat => ({
      id: heatId(level, i + 1),
      level,
      round: i + 1,
      laps: lapsForLevel(level, isFinal),
      slots: Array.from({ length: size }, (_, s) =>
        level === 1
          ? { ...emptySlot(), rider: draw[i * 2 + s] ?? null }
          : emptySlot(heatId(level - 1, i * size + s + 1)),
      ),
      run: null,
      result: null,
    }))
  })
}

/** Fisher-Yates. `random` returns a number in [0, 1), so tests can pass a seeded one. */
export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

export function swapPlaces<T>(items: readonly T[], a: number, b: number): T[] {
  const out = [...items]
  if (a in out && b in out) [out[a], out[b]] = [out[b], out[a]]
  return out
}

/** Heats in the draw with both riders. They come first, so there's someone to bring back for the rest. */
export const fullHeats = (draw: readonly RiderId[]) => Math.floor(draw.length / 2)

/** Moves a full heat, counted from 0, to another one's spot. The ones in between move over. */
export function moveHeat(draw: readonly RiderId[], from: number, to: number): RiderId[] {
  const count = fullHeats(draw)
  if (from === to || ![from, to].every((heat) => Number.isInteger(heat) && heat >= 0 && heat < count)) return [...draw]
  const pairs = Array.from({ length: count }, (_, i) => draw.slice(i * 2, i * 2 + 2))
  pairs.splice(to, 0, ...pairs.splice(from, 1))
  return [...pairs.flat(), ...draw.slice(count * 2)]
}
