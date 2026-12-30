import 'server-only'
import { getCourseShape, type CourseShape } from '../lib/courseShape'
import { getCourses, getEventMapItems, type SanityCourse, type SanityEventMapItem } from '../lib/sanity'
import { isDraft, sanityWriter } from '../lib/sanityWriter'

/** An event a course can be added to. */
export interface CourseEvent {
  id: string
  name: string
  date: string | null
  /** The shared course it uses. */
  courseId: string | null
  /** It uses a course, shared or its own. */
  hasCourse: boolean
  /** Riders are picking its course, or will be. */
  hasVote: boolean
}

export interface MapData {
  courses: SanityCourse[]
  /** Older races with a course of their own. */
  races: SanityEventMapItem[]
  /** Small drawings for the course index, by the GPX file's address. */
  shapes: Record<string, CourseShape>
  /** Null when nothing can be saved. */
  events: CourseEvent[] | null
  failed: boolean
}

/** Every event, including drafts and unannounced races. */
async function getCourseEvents(): Promise<CourseEvent[] | null> {
  const writer = sanityWriter()
  if (!writer) return null
  const docs = await writer.fetch<(Omit<CourseEvent, 'id' | 'name'> & { _id: string; name: string | null })[]>(
    `*[_type == "event" && !(_id in path("versions.**"))] | order(date desc){
      _id,
      name,
      date,
      "courseId": course._ref,
      "hasCourse": defined(course) || defined(map.asset),
      "hasVote": !defined(course) && !defined(map.asset) && count(courseOptions) > 1
    }`,
    {},
    { cache: 'no-store' },
  )
  const events = new Map<string, CourseEvent>()
  for (const { _id, name, ...event } of docs) {
    const id = _id.replace(/^drafts\./, '')
    // A draft has the newest name and date.
    if (events.has(id) && !isDraft(_id)) continue
    events.set(id, { ...event, id, name: name || 'Untitled', hasVote: Boolean(event.hasVote) })
  }
  return [...events.values()]
}

/** Everything the mapmaker starts with. For organizers only: it includes courses that are still secret. */
export async function getMapData(): Promise<MapData> {
  try {
    const [courses, races, events] = await Promise.all([getCourses(), getEventMapItems(), getCourseEvents()])
    const urls = [...new Set([...courses, ...races].map(({ url }) => url))]
    const shapes = await Promise.all(urls.map(async (url) => [url, await getCourseShape(url)] as const))
    return {
      courses,
      races,
      events,
      shapes: Object.fromEntries(shapes.filter((entry): entry is [string, CourseShape] => entry[1] !== null)),
      failed: false,
    }
  } catch (error) {
    console.error('Error loading the mapmaker:', error)
    return { courses: [], races: [], shapes: {}, events: [], failed: true }
  }
}
