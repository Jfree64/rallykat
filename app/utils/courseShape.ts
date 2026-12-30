import type { TrackPoint } from './gpxParser'

const SIZE = 100

export type CourseShape = [number, number][]

/** Flattens a course to a 100 × 100 box, centered, with north up. */
export function flattenCourse(points: TrackPoint[]): CourseShape | null {
  if (points.length < 2) return null
  const squeeze = Math.cos((points[0].lat * Math.PI) / 180) // A degree of longitude is shorter up here.
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity]
  const flat = points.map(({ lat, lon }) => {
    const [x, y] = [lon * squeeze, -lat]
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
    return [x, y]
  })
  const scale = SIZE / Math.max(right - left, bottom - top)
  if (!Number.isFinite(scale)) return null
  const round = (n: number) => Math.round(n * 10) / 10
  return flat.map(([x, y]) => [
    round((x - (left + right) / 2) * scale + SIZE / 2),
    round((y - (top + bottom) / 2) * scale + SIZE / 2),
  ])
}
