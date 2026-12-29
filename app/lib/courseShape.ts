import 'server-only'
import { parseGPX } from '../utils/gpxParser'

// A race's course as a small drawing, for the marks in components/acid/CourseMark.

const SIZE = 100
const TIMEOUT_MS = 3000

export type CourseShape = [number, number][]

/** The course flattened to a 100 × 100 box, centered, with north up. */
function toShape(gpx: string): CourseShape | null {
  const points = parseGPX(gpx)
  if (points.length < 3) return null
  const squeeze = Math.cos((points[0].lat * Math.PI) / 180) // A degree of longitude is shorter up here.
  const flat = points.map(({ lat, lon }) => [lon * squeeze, -lat] as const)
  const xs = flat.map(([x]) => x)
  const ys = flat.map(([, y]) => y)
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const scale = SIZE / Math.max(right - left, bottom - top)
  if (!Number.isFinite(scale)) return null
  const round = (n: number) => Math.round(n * 10) / 10
  return flat.map(([x, y]) => [
    round((x - (left + right) / 2) * scale + SIZE / 2),
    round((y - (top + bottom) / 2) * scale + SIZE / 2),
  ])
}

/** Null when there's no course, or it doesn't load in time. The page works without it. */
export async function getCourseShape(url: string | null | undefined): Promise<CourseShape | null> {
  if (!url) return null
  try {
    // Sanity gives an edited file a new address, so an old one never changes.
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), next: { revalidate: 86400 } })
    return response.ok ? toShape(await response.text()) : null
  } catch {
    return null
  }
}
