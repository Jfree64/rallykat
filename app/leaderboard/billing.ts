import { fitLines, measure } from '../components/acid/fitText'

// Lays the standings out like the billing on a gig poster: the leaders get a line each, then the
// type steps down and riders share lines. Every line is set to run the full width.

export interface Billed {
  rank: number
  name: string
  points: number | null
}

/** Where one rider goes on one layout. Sizes are in hundredths of the poster's width. */
export interface Placement {
  type: number
  /** Width of the rank and name, in em. */
  em: number
  /** Space before the next rider, or before the points for a rider alone on a line. */
  gap: number
  alone: boolean
  /** The name takes more than one line. */
  wrap: boolean
}

export interface Layout {
  /** Smallest type, and the smallest type for points. */
  minType: number
  minPoints: number
  /** How many riders get a line to themselves, from the top. */
  alone: number
}

const TRACKING = -0.02

// These match .rank, .points and .unit in page.module.css.
const RANK_GAP = 0.14
const POINTS_SCALE = 0.5
const POINTS_GAP = 0.5
const UNIT_EM = 1

const RIDER_GAP = 0.45
/** How wide the leaders' names can get before they break. */
const LEADERS = [9, 18, 18]
const MAX_TYPE = 20
/** How big each line should be next to the one above. */
const STEP = 0.76

/** In em of the points size. */
export const pointsWidth = (points: number | null) =>
  points === null ? 0 : Math.max(measure(String(points)).em, UNIT_EM)

interface Entry {
  rank: number
  /** Rank and name, in em of the type size. */
  em: number
  /** Points, in em of the points size. */
  points: number
  wrap: boolean
}

/** Names wider than `breakEm` go on several lines, and no line gets wider than `maxEm`. */
function toEntry({ rank, name, points }: Billed, breakEm: number, maxEm: number): Entry {
  const lines = fitLines(name, breakEm, TRACKING)
  const widest = Math.max(...lines.map((line) => line.em))
  const wrap = lines.length > 1 || widest > maxEm
  return {
    rank,
    em: measure(String(rank), TRACKING).em + RANK_GAP + (wrap ? Math.min(widest + 0.1, maxEm) : widest),
    points: points === null ? 0 : POINTS_GAP + pointsWidth(points),
    wrap,
  }
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

/** The type size that makes these riders exactly fill a line. */
function fillLine(line: Entry[], minPoints: number): number {
  const em = sum(line.map((entry) => entry.em)) + RIDER_GAP * (line.length - 1)
  const points = sum(line.map((entry) => entry.points))
  const type = 100 / (em + points * POINTS_SCALE)
  return type * POINTS_SCALE >= minPoints ? type : (100 - points * minPoints) / em
}

export function billing(riders: Billed[], { minType, minPoints, alone }: Layout): Placement[] {
  if (riders.length === 0) return []
  const maxEm = (100 - 1.5 * minPoints) / minType - 1
  const entries = riders.map((rider, i) => toEntry(rider, Math.min(LEADERS[i] ?? maxEm, maxEm), maxEm))

  type Plan = { cost: number; lines: { end: number; type: number }[] }
  const seen = new Map<string, Plan>()

  // The best way to set everyone from `start` on, under a line of size `above`.
  const plan = (start: number, above: number): Plan => {
    if (start === entries.length) return { cost: 0, lines: [] }
    const key = `${start} ${above.toFixed(1)}`
    const known = seen.get(key)
    if (known) return known

    const tied = entries[start].rank === entries[start - 1]?.rank
    const most = tied || start === 0 ? above : Math.max(above * 0.92, Math.min(above, minType * 1.2))
    const target = Math.max(above * STEP, minType * 1.1)
    let best: Plan = { cost: Infinity, lines: [] }
    const last = start < alone ? start + 1 : entries.length
    for (let end = start + 1; end <= last; end++) {
      const full = fillLine(entries.slice(start, end), minPoints)
      if (end > start + 1 && full < minType) break
      const type = Math.min(full, most)
      // A name so long it takes several lines doesn't hold back everyone after it.
      const rest = plan(end, start > 0 && entries[start].wrap ? Math.max(type, above * STEP) : type)
      const cost =
        Math.log(type / target) ** 2 +
        // Lines that come up short. It shows most with one rider.
        (end === start + 1 ? 6 : 5) * (1 - type / full) ** 2 +
        // Riders on the same rank in different sizes.
        (tied ? 4 * Math.log(type / above) ** 2 : 0) +
        // Small type, for everyone who gets it.
        0.4 * ((end - start) / entries.length) * Math.max(0, Math.log((minType * 2.2) / type)) +
        rest.cost
      if (cost < best.cost) best = { cost, lines: [{ end, type }, ...rest.lines] }
    }
    seen.set(key, best)
    return best
  }

  let start = 0
  return plan(0, MAX_TYPE).lines.flatMap(({ end, type }) => {
    const line = entries.slice(start, end)
    start = end
    const points = Math.max(type * POINTS_SCALE, minPoints)
    const spare = 100 - sum(line.map((entry) => entry.em * type + entry.points * points))
    return line.map(({ em, wrap }, i) => ({
      type,
      em,
      gap: line.length === 1 ? spare : i < line.length - 1 ? spare / (line.length - 1) : 0,
      alone: line.length === 1,
      wrap,
    }))
  })
}
