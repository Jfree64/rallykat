import 'server-only'
import { getCourseShape, type CourseShape } from '../lib/courseShape'
import { getCourses, getEvents, type SanityCourse } from '../lib/sanity'
import { isDraft, sanityWriter } from '../lib/sanityWriter'
import { getSeriesInks, type Ink } from '../lib/seriesInk'

/** An event a course can be added to. */
export interface CourseEvent {
  id: string
  name: string
  date: string | null
  /** The course it uses. */
  courseId: string | null
  /** Riders are picking its course, or will be. */
  hasVote: boolean
}

export interface MapData {
  courses: SanityCourse[]
  /** Small drawings for the course index, by the GPX file's address. */
  shapes: Record<string, CourseShape>
  /** Each race's ink, by the race's id. */
  inks: Record<string, Ink>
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
      "hasVote": !defined(course) && count(courseOptions) > 1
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

/** The mapmaker works without them. */
async function getInks(): Promise<Record<string, Ink>> {
  try {
    const events = await getEvents()
    const inkOf = getSeriesInks(events)
    return Object.fromEntries(events.filter(({ series }) => series).map(({ _id, series }) => [_id, inkOf(series)]))
  } catch (error) {
    console.error('Error loading series for the mapmaker:', error)
    return {}
  }
}

/** Everything the mapmaker starts with. For organizers only: it includes courses that are still secret. */
export async function getMapData(): Promise<MapData> {
  try {
    const [courses, events, inks] = await Promise.all([getCourses(), getCourseEvents(), getInks()])
    const urls = [...new Set(courses.map(({ url }) => url))]
    const shapes = await Promise.all(urls.map(async (url) => [url, await getCourseShape(url)] as const))
    return {
      courses,
      events,
      inks,
      shapes: Object.fromEntries(shapes.filter((entry): entry is [string, CourseShape] => entry[1] !== null)),
      failed: false,
    }
  } catch (error) {
    console.error('Error loading the mapmaker:', error)
    return { courses: [], shapes: {}, inks: {}, events: [], failed: true }
  }
}
