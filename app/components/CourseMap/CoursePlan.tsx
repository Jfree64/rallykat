import type { CourseShape } from '../../lib/courseShape'
import type { TrackPoint } from '../../utils/gpxParser'

const SIZE = 100

/** Flattens a course to a 100 × 100 box with north up. The browser's version of lib/courseShape. */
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

/** A course as a line drawing, seen from above. Drawn in currentColor. */
export default function CoursePlan({ shape, className }: { shape: CourseShape; className?: string }) {
  return (
    <svg className={className} viewBox="-6 -6 112 112" aria-hidden="true" focusable="false">
      <path
        d={`M${shape.map(([x, y]) => `${x} ${y}`).join('L')}`}
        pathLength={1}
        fill="none"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
