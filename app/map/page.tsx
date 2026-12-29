import type { Metadata } from 'next'
import { eventStartsAt, isMoreThanWeekAway } from '../(events)/races'
import { getCourseShape, type CourseShape } from '../lib/courseShape'
import { getEventMapItems } from '../lib/sanity'
import Mapmaker from './Mapmaker'

export const metadata: Metadata = {
  title: 'Mapmaker',
  description: 'See every RallyKat course in 3D, draw your own and export it as a video.',
}

export const revalidate = 60

/** Small drawings for the course index, by event. The list itself comes from /api/gpx-files. */
async function getShapes(): Promise<Record<string, CourseShape>> {
  try {
    const now = Date.now()
    // The same rule as that API: a course stays secret until a week before its race.
    const items = (await getEventMapItems()).filter(({ date }) => {
      const startsAt = eventStartsAt(date)
      return startsAt === null || !isMoreThanWeekAway(startsAt, now)
    })
    const shapes = await Promise.all(items.map(async ({ id, url }) => [id, await getCourseShape(url)] as const))
    return Object.fromEntries(shapes.filter((entry): entry is [string, CourseShape] => entry[1] !== null))
  } catch (error) {
    console.error('Error drawing the course index:', error)
    return {} // The index still has every name.
  }
}

export default async function MapPage() {
  return <Mapmaker shapes={await getShapes()} />
}
