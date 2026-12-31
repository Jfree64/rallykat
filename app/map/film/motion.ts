// Everything here takes progress from 0 to 1.

export const clamp = (n: number, min = 0, max = 1) => Math.min(Math.max(n, min), max)
export const mix = (from: number, to: number, at: number) => from + (to - from) * at
/** How far `t` is through a stretch of time. */
export const progress = (t: number, start: number, seconds: number) => clamp((t - start) / seconds)

export const easeOut = (p: number) => 1 - (1 - p) ** 4
/** Goes a little too far, then comes back. */
export const spring = (p: number) => 1 - Math.exp(-6.5 * p) * Math.cos(9 * p) * (1 - p)
/** Jumps instead of gliding, like the headings on the site. */
export const steps = (p: number, count = 9) => Math.ceil(p * count) / count

/** How far something gets that takes `ramp` seconds to reach a speed of 1 per second. */
export function rampUp(t: number, ramp: number) {
  if (t <= 0) return 0
  if (t >= ramp) return t - ramp / 2
  const p = t / ramp
  return ramp * (p ** 3 - p ** 4 / 2)
}

const TIP_DEGREES = 60

/** How far the course has tipped over, turned with it and spread into layers, `t` seconds in. */
export const tipOver = (t: number) => easeOut(clamp(t))

/** One full turn from a standstill. It starts with a quick swing, as the course tips over. */
export function turnFromRest(t: number, seconds: number) {
  const since = clamp(t, 0, seconds)
  return TIP_DEGREES * tipOver(since) + ((360 - TIP_DEGREES) * rampUp(since, 1)) / rampUp(seconds, 1)
}
