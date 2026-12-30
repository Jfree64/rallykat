'use server'

import { z } from 'zod'
import { eventStartsAt, isMoreThanWeekAway } from '../(events)/races'
import { ACCESS_MESSAGES, organizerProblem } from '../lib/raceNight/server/access'
import { writeToken } from '../lib/raceNight/server/http'
import { client } from '../lib/sanity'
import { buildGPX, calculateDistanceFeet, courseFileName } from '../utils/gpxParser'

export interface CourseEvent {
  id: string
  name: string
  date: string | null
  hasMap: boolean
}

export type CourseEvents = { events: CourseEvent[] } | { error: string }

export type UploadResult = { ok: true; message: string; href: string | null } | { ok: false; message: string }

const NO_TOKEN = 'SANITY_API_WRITE_TOKEN isn’t set on the server, so courses can’t be added to events.'

function sanityWriter() {
  const token = writeToken()
  return token ? client.withConfig({ token, useCdn: false, perspective: 'raw' }) : null
}

const isDraft = (id: string) => id.startsWith('drafts.')
const publishedId = (id: string) => id.replace(/^drafts\./, '')

/** Every event, including drafts and unannounced races. Null for anyone but an organizer. */
export async function getCourseEvents(): Promise<CourseEvents | null> {
  try {
    if (await organizerProblem()) return null
    const writer = sanityWriter()
    if (!writer) return { error: NO_TOKEN }

    const docs = await writer.fetch<{ _id: string; name: string | null; date: string | null; hasMap: boolean }[]>(
      `*[_type == "event" && !(_id in path("versions.**"))] | order(date desc){
        _id, name, date, "hasMap": defined(map.asset)
      }`,
      {},
      { cache: 'no-store' },
    )
    const events = new Map<string, CourseEvent>()
    for (const doc of docs) {
      const id = publishedId(doc._id)
      // A draft has the newest name and date.
      if (events.has(id) && !isDraft(doc._id)) continue
      events.set(id, { id, name: doc.name || 'Untitled', date: doc.date, hasMap: doc.hasMap })
    }
    return { events: [...events.values()] }
  } catch (error) {
    console.error('Error loading events for the map:', error)
    return { error: 'Unable to load events. Refresh the page to try again.' }
  }
}

const uploadSchema = z.object({
  eventId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
  name: z.string().trim().min(1).max(100),
  points: z
    .array(z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) }))
    .min(2, 'A course needs at least two points.')
    .max(10_000, 'That course has over 10,000 points. Simplify the GPX file and try again.'),
})

/** Saves a course as an event's GPX map, replacing any map it had. */
export async function addCourseToEvent(input: z.input<typeof uploadSchema>): Promise<UploadResult> {
  try {
    const problem = await organizerProblem()
    if (problem) {
      const expired = problem === 'signed-out'
      return { ok: false, message: expired ? 'Your session expired. Sign in again to add courses.' : ACCESS_MESSAGES[problem] }
    }
    const writer = sanityWriter()
    if (!writer) return { ok: false, message: NO_TOKEN }

    const parsed = uploadSchema.safeParse(input)
    if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message }
    const { eventId, name, points } = parsed.data

    const docs = await writer.fetch<{ _id: string; name: string | null; date: string | null; slug: string | null }[]>(
      `*[_type == "event" && _id in [$id, "drafts." + $id]]{ _id, name, date, "slug": slug.current }`,
      { id: eventId },
      { cache: 'no-store' },
    )
    if (!docs.length) return { ok: false, message: 'That event no longer exists. Refresh the page.' }

    const asset = await writer.assets.upload('file', Buffer.from(buildGPX(name, points), 'utf8'), {
      filename: `${courseFileName(name)}.gpx`,
      contentType: 'application/gpx+xml',
    })

    // Update an open draft too, or publishing it later would bring the old map back.
    const fields = {
      map: { _type: 'file', asset: { _type: 'reference', _ref: asset._id } },
      length: Math.round(calculateDistanceFeet(points)),
    }
    await docs
      .reduce((transaction, doc) => transaction.patch(doc._id, { set: fields }), writer.transaction())
      .commit()

    const published = docs.find((doc) => !isDraft(doc._id))
    const eventName = (published ?? docs[0]).name || 'the event'
    if (!published) {
      return { ok: true, message: `Added to ${eventName}, which is still a draft. Publish it in the Studio.`, href: null }
    }
    const startsAt = eventStartsAt(published.date ?? undefined)
    const hidden = startsAt !== null && isMoreThanWeekAway(startsAt, Date.now())
    return {
      ok: true,
      message: `Added to ${eventName}.${hidden ? ' It joins the course list a week before the race.' : ''}`,
      href: published.slug ? `/events/${published.slug}` : null,
    }
  } catch (error) {
    console.error('Error adding a course to an event:', error)
    return { ok: false, message: 'Unable to save the course. Try again.' }
  }
}
