import type { HeatRun, LapEvent, RiderId } from './types.ts'

// Works only from timestamps, never from a running counter, so a locked screen
// or a reload can't lose time.

/** Nobody laps this fast: a second tap inside it is a bounce or a double tap. */
export const MIN_LAP_MS = 1500
/** Closer than this is within the error of a thumb, so the organizer calls it. */
export const TOO_CLOSE_MS = 150

export interface Standing {
  riderId: RiderId
  laps: number
  lapsLeft: number
  /** Each lap's duration, in order. */
  splits: number[]
  /** Time over the full distance. Null until they finish. */
  finishMs: number | null
  dnf: boolean
}

export const newRun = (now: number): HeatRun => ({ startedAt: now, laps: [], dnf: [], endedAt: null })

const lapsOf = (run: HeatRun, riderId: RiderId) => run.laps.filter((lap) => lap.riderId === riderId)

export function standingOf(run: HeatRun, riderId: RiderId, laps: number): Standing {
  const times = lapsOf(run, riderId).map((lap) => lap.at)
  const splits = times.map((at, i) => at - (i === 0 ? run.startedAt : times[i - 1]))
  return {
    riderId,
    laps: times.length,
    lapsLeft: Math.max(0, laps - times.length),
    splits,
    finishMs: times.length >= laps ? times[laps - 1] - run.startedAt : null,
    dnf: run.dnf.includes(riderId),
  }
}

/** Adds a lap, or returns the same run when it doesn't count. */
export function recordLap(run: HeatRun, event: LapEvent, riders: RiderId[], laps: number): HeatRun {
  if (run.endedAt !== null || !riders.includes(event.riderId) || run.dnf.includes(event.riderId)) return run
  const previous = lapsOf(run, event.riderId)
  if (previous.length >= laps) return run
  // The phone's clock can be corrected mid-heat. Never let time run backwards.
  const at = Math.max(event.at, run.laps.at(-1)?.at ?? run.startedAt)
  if (at - (previous.at(-1)?.at ?? run.startedAt) < MIN_LAP_MS) return run
  return { ...run, laps: [...run.laps, { ...event, at }] }
}

/** Takes back the last tap and reopens the heat if it had been ended. */
export const undoLap = (run: HeatRun): HeatRun =>
  run.endedAt !== null ? { ...run, endedAt: null } : { ...run, laps: run.laps.slice(0, -1) }

export const toggleDnf = (run: HeatRun, riderId: RiderId): HeatRun => ({
  ...run,
  dnf: run.dnf.includes(riderId) ? run.dnf.filter((id) => id !== riderId) : [...run.dnf, riderId],
})

/** Over when everyone still riding has done every lap, or the organizer ended it. */
export const isRunOver = (run: HeatRun, riders: RiderId[], laps: number) =>
  run.endedAt !== null ||
  riders.every((id) => run.dnf.includes(id) || lapsOf(run, id).length >= laps)

export interface Proposal {
  /** Best guess at the finishing order, everyone included. */
  order: Standing[]
  winner: RiderId | null
  second: RiderId | null
  /** Two places were closer than a thumb can time. */
  tooClose: boolean
}

export function proposeResult(run: HeatRun, riders: RiderId[], laps: number): Proposal {
  const lastLap = (s: Standing) => s.splits.reduce((sum, split) => sum + split, 0)
  const order = riders
    .map((id) => standingOf(run, id, laps))
    .sort(
      (a, b) =>
        Number(a.dnf) - Number(b.dnf) ||
        (a.finishMs ?? Infinity) - (b.finishMs ?? Infinity) || // Infinity - Infinity is NaN, so falls through
        b.laps - a.laps ||
        lastLap(a) - lastLap(b),
    )

  const riding = order.filter((s) => !s.dnf)
  const close = (a?: Standing, b?: Standing) =>
    a?.finishMs != null && b?.finishMs != null && b.finishMs - a.finishMs < TOO_CLOSE_MS
  const winnerClose = close(riding[0], riding[1])
  const secondClose = close(riding[1], riding[2])

  // With nobody across the line a tap was probably missed, so don't guess. The
  // exception is the last rider standing.
  const winner =
    !winnerClose && riding[0] && (riding[0].finishMs !== null || riding.length === 1) ? riding[0].riderId : null
  const runnerUp = riding[1]
  const second =
    riders.length === 3 && winner && !secondClose && runnerUp && (runnerUp.finishMs !== null || riding.length === 2)
      ? runnerUp.riderId
      : null

  return { order, winner, second, tooClose: winnerClose || (riders.length === 3 && secondClose) }
}

/** "1:04.2", or "9.8" under a minute. */
export function formatMs(ms: number): string {
  const tenths = Math.max(0, Math.floor(ms / 100))
  const minutes = Math.floor(tenths / 600)
  const seconds = Math.floor((tenths % 600) / 10)
  const rest = `${minutes ? String(seconds).padStart(2, '0') : seconds}.${tenths % 10}`
  return minutes ? `${minutes}:${rest}` : rest
}
