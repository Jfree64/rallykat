// Where the card, the light and the bike are at any moment of the GIF and the video.

export const LOOP_SECONDS = 8

export interface Pose {
  /** Around the card's upright axis, in radians. 0 shows the front and π the back. */
  turn: number
  /** The card leaning away at the right and at the bottom, in radians. */
  leanX: number
  leanY: number
  /** Where the light's reflection lands, in card units from the middle. */
  lightX: number
  lightY: number
  /** 0 is plain print and 1 is foil in full light. */
  shine: number
  /** Toward the viewer, in card units. */
  lift: number
  /** The bike's angle, in radians from how it's shown when it's still. */
  bike: number
}

const TAU = Math.PI * 2
const FLIP_SECONDS = 0.9
const FLIP_TO_BACK = 3.6
const FLIP_TO_FRONT = LOOP_SECONDS - FLIP_SECONDS

const ease = (t: number) => {
  const x = Math.min(1, Math.max(0, t))
  return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2
}

/** The front with the bike turning, a flip to the back, and a flip home. The end runs into the start. */
export function loopPose(seconds: number): Pose {
  const time = ((seconds % LOOP_SECONDS) + LOOP_SECONDS) % LOOP_SECONDS
  const around = (time / LOOP_SECONDS) * TAU
  return {
    turn: Math.PI * (ease((time - FLIP_TO_BACK) / FLIP_SECONDS) + ease((time - FLIP_TO_FRONT) / FLIP_SECONDS)),
    leanX: 0.13 * Math.sin(around * 2),
    leanY: 0.07 * Math.sin(around * 2 + 1.2),
    lightX: 430 * Math.sin(around * 2 - 0.6),
    lightY: -520 * Math.cos(around * 2 + 0.3),
    shine: 0.85,
    lift: 0,
    // Two turns, so the front gets a whole one before it flips.
    bike: around * 2,
  }
}

/** The same angle, as close to another as it can be, so nothing unwinds the long way round. */
export const nearestTurn = (angle: number, to: number) => angle + TAU * Math.round((to - angle) / TAU)
