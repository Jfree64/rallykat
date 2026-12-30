import 'server-only'
import { flattenCourse, type CourseShape } from '../utils/courseShape'
import { parseGPX } from '../utils/gpxParser'

// A race's course as a small drawing, for the marks in components/acid/CourseMark.

export type { CourseShape }

const TIMEOUT_MS = 3000

/** Null when there's no course, or it doesn't load in time. The page works without it. */
export async function getCourseShape(url: string | null | undefined): Promise<CourseShape | null> {
  if (!url) return null
  try {
    // Sanity gives an edited file a new address, so an old one never changes.
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), next: { revalidate: 86400 } })
    return response.ok ? flattenCourse(parseGPX(await response.text())) : null
  } catch {
    return null
  }
}
