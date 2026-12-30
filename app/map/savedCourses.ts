import type { TrackPoint } from '../utils/gpxParser'

// Courses someone drew or uploaded, and the one they're drawing now. Kept in this browser only.

export interface SavedCourse {
  id: string
  name: string
  points: TrackPoint[]
  /** The older race this started from, if any. */
  eventId?: string
  /** The shared course this is a changed copy of, if any. */
  courseId?: string
}

/** What the drawing map starts from, and the unfinished drawing it leaves behind. */
export interface CourseDraft {
  name: string
  points: TrackPoint[]
  /** The last point joins back up to the first. */
  closed: boolean
  /** Set when changing a saved course instead of making a new one. */
  savedId?: string
  eventId?: string
  courseId?: string
}

const COURSES_KEY = 'rallykat:courses'
const DRAFT_KEY = 'rallykat:course-draft'

const isPoints = (value: unknown): value is TrackPoint[] =>
  Array.isArray(value) && value.every((p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lon))

const isCourse = (value: unknown): value is SavedCourse | CourseDraft => {
  const course = value as Partial<SavedCourse> | null
  return typeof course?.name === 'string' && isPoints(course.points)
}

// Storage throws when it's full or blocked. The course still works until the page is closed.
function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch (error) {
    console.warn('Unable to save the course in this browser:', error)
  }
}

export function loadCourses(): SavedCourse[] {
  const courses = read(COURSES_KEY)
  return Array.isArray(courses) ? courses.filter((c): c is SavedCourse => isCourse(c) && 'id' in c) : []
}

export const storeCourses = (courses: SavedCourse[]) => write(COURSES_KEY, courses)

export function loadDraft(): CourseDraft | null {
  const draft = read(DRAFT_KEY)
  return isCourse(draft) && draft.points.length ? { ...(draft as CourseDraft) } : null
}

export const storeDraft = (draft: CourseDraft | null) => write(DRAFT_KEY, draft)

const samePlace = (a: TrackPoint, b: TrackPoint) =>
  Math.abs(a.lat - b.lat) < 1e-7 && Math.abs(a.lon - b.lon) < 1e-7

/** Splits a loop's repeated last point off, so its start can be dragged as one point. */
export function openLoop(points: TrackPoint[]): Pick<CourseDraft, 'points' | 'closed'> {
  const closed = points.length > 3 && samePlace(points[0], points[points.length - 1])
  return { points: closed ? points.slice(0, -1) : points, closed }
}

export const closeLoop = ({ points, closed }: Pick<CourseDraft, 'points' | 'closed'>): TrackPoint[] =>
  closed && points.length > 2 ? [...points, points[0]] : points
