import { flattenCourse } from '../../utils/courseShape.ts'
import type { TrackPoint } from '../../utils/gpxParser'

export type Point = [number, number]

// The course is drawn up to twenty times a frame, so uploads with thousands of points are thinned out.
const MAX_POINTS = 500

export interface CourseLine {
  /** What's left after thinning, in the direction it's raced. */
  points: TrackPoint[]
  /** The same points from above, in a circle with a radius of 1 around the middle. */
  flat: Point[]
  /** How far along the course each point is, from 0 to 1. */
  along: number[]
  closed: boolean
}

export function createLine(track: TrackPoint[], reverse: boolean): CourseLine | null {
  const every = Math.ceil(track.length / MAX_POINTS)
  const points = track.filter((_, i) => i % every === 0 || i === track.length - 1)
  if (reverse) points.reverse()
  const shape = flattenCourse(points)
  if (!shape) return null

  const radius = Math.max(...shape.map(([x, y]) => Math.hypot(x - 50, y - 50)))
  const flat = shape.map(([x, y]): Point => [(x - 50) / radius, (y - 50) / radius])
  const along = [0]
  for (let i = 1; i < flat.length; i++) {
    along.push(along[i - 1] + Math.hypot(flat[i][0] - flat[i - 1][0], flat[i][1] - flat[i - 1][1]))
  }
  const length = along[along.length - 1]
  const [first, last] = [flat[0], flat[flat.length - 1]]
  return {
    points,
    flat,
    along: along.map((distance) => distance / length),
    closed: Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.05,
  }
}

/** Where something `distance` along the line is, from 0 to 1. */
export function pointAt({ along }: CourseLine, points: Point[], distance: number): Point {
  const i = Math.max(1, along.findIndex((a) => a >= distance))
  const [a, b] = [points[i - 1], points[i]]
  const part = (distance - along[i - 1]) / (along[i] - along[i - 1] || 1)
  return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part]
}

/** Strokes the line, or only the part between `from` and `to`. */
export function strokeLine(ctx: CanvasRenderingContext2D, line: CourseLine, points: Point[], from = 0, to = 1) {
  if (to <= from) return
  ctx.beginPath()
  ctx.moveTo(...pointAt(line, points, from))
  points.forEach((point, i) => {
    if (line.along[i] > from && line.along[i] < to) ctx.lineTo(...point)
  })
  if (from === 0 && to === 1 && line.closed) ctx.closePath()
  else ctx.lineTo(...pointAt(line, points, to))
  ctx.stroke()
}
