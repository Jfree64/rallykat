'use server'

import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import type { SanityClient } from 'next-sanity'
import { z } from 'zod'
import { COURSE_TYPES, DIFFICULTIES, FEATURE_MAX } from '../../cms/utils/courseOptions'
import { eventStartsAt, isMoreThanWeekAway } from '../(events)/races'
import { ACCESS_MESSAGES, organizerProblem } from '../lib/raceNight/server/access'
import { isDraft, patchWithDraft, sanityWriter } from '../lib/sanityWriter'
import { buildGPX, courseFileName, type TrackPoint } from '../utils/gpxParser'

type Failure = { ok: false; message: string }
export type SaveResult = { ok: true; message: string; courseId: string } | Failure
export type AddResult = { ok: true; message: string; href: string | null } | Failure

const fail = (message: string): Failure => ({ ok: false, message })

/** Something to save with, or why there isn't. */
async function getWriter() {
  const problem = await organizerProblem()
  if (problem === 'signed-out') return fail('Your session expired. Sign in again to save courses.')
  if (problem) return fail(ACCESS_MESSAGES[problem])
  const writer = sanityWriter()
  return writer ? { ok: true as const, writer } : fail('SANITY_API_WRITE_TOKEN isn’t set on the server, so nothing can be saved.')
}

function refreshPages() {
  revalidatePath('/')
  revalidatePath('/events/[event]', 'page')
  revalidatePath('/map')
}

const sanityId = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/)
const oneOf = (options: { value: string }[]) =>
  z.string().refine((value) => options.some((option) => option.value === value)).nullable()

const courseSchema = z.object({
  /** The course to change. Left out for a new one. */
  courseId: sanityId.optional(),
  name: z.string().trim().min(1, 'Give the course a name.').max(100),
  /** In feet. Null to use the length measured from the map. */
  length: z.number().int().min(1, 'The length has to be at least 1 foot.').max(999_999).nullable(),
  courseType: oneOf(COURSE_TYPES),
  difficulty: oneOf(DIFFICULTIES),
  feature: z.string().trim().max(FEATURE_MAX, `Keep the feature to ${FEATURE_MAX} characters.`),
  /** Left out to keep the map it has, along with its name. */
  points: z
    .array(z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) }))
    .min(2, 'A course needs at least two points.')
    .max(10_000, 'That course has over 10,000 points. Simplify the GPX file and try again.')
    .optional(),
})

async function uploadMap(writer: SanityClient, name: string, points: TrackPoint[]) {
  const asset = await writer.assets.upload('file', Buffer.from(buildGPX(name, points), 'utf8'), {
    filename: `${courseFileName(name)}.gpx`,
    contentType: 'application/gpx+xml',
  })
  return { _type: 'file', asset: { _type: 'reference', _ref: asset._id } }
}

/** Saves a course any race can use, or changes one for every race that uses it. */
export async function saveCourse(input: z.input<typeof courseSchema>): Promise<SaveResult> {
  try {
    const access = await getWriter()
    if (!access.ok) return access
    const { writer } = access

    const parsed = courseSchema.safeParse(input)
    if (!parsed.success) return fail(parsed.error.issues[0].message)
    const { courseId, name, points, length, courseType, difficulty, feature } = parsed.data
    if (!courseId && !points) return fail('Draw or upload the course first.')

    if (courseId) {
      const exists = await writer.fetch<boolean>(
        'defined(*[_type == "course" && _id == $courseId][0]._id)',
        { courseId },
        { cache: 'no-store' },
      )
      if (!exists) return fail('That course no longer exists. Save this as a new one.')
    }

    const details = Object.entries({ length, courseType, difficulty, feature: feature || null })
    const fields = {
      ...(points && { name, map: await uploadMap(writer, name, points) }),
      ...Object.fromEntries(details.filter(([, value]) => value !== null)),
    }

    const id = courseId ?? randomUUID()
    if (courseId) {
      const unset = details.filter(([, value]) => value === null).map(([field]) => field)
      await patchWithDraft(writer, id, { set: fields, ...(unset.length && { unset }) })
    } else {
      await writer.create({ _id: id, _type: 'course', ...fields })
    }
    refreshPages()
    return { ok: true, message: courseId ? `Updated ${name}.` : `Saved ${name}.`, courseId: id }
  } catch (error) {
    console.error('Error saving a course:', error)
    return fail('Unable to save the course. Try again.')
  }
}

const addSchema = z.object({ eventId: sanityId, courseId: sanityId })

/** Makes a course the one an event uses. */
export async function addCourseToEvent(input: z.input<typeof addSchema>): Promise<AddResult> {
  try {
    const access = await getWriter()
    if (!access.ok) return access
    const { writer } = access

    const parsed = addSchema.safeParse(input)
    if (!parsed.success) return fail('Choose a course and an event.')
    const { eventId, courseId } = parsed.data

    const { docs, courseName } = await writer.fetch<{
      docs: { _id: string; name: string | null; date: string | null; slug: string | null }[]
      courseName: string | null
    }>(
      `{
        "docs": *[_type == "event" && _id in [$eventId, "drafts." + $eventId]]{ _id, name, date, "slug": slug.current },
        "courseName": *[_type == "course" && _id == $courseId][0].name
      }`,
      { eventId, courseId },
      { cache: 'no-store' },
    )
    if (!docs.length) return fail('That event no longer exists. Refresh the page.')
    if (!courseName) return fail('That course no longer exists. Refresh the page.')

    await patchWithDraft(writer, eventId, { set: { course: { _type: 'reference', _ref: courseId } } })
    refreshPages()

    const published = docs.find((doc) => !isDraft(doc._id))
    const eventName = (published ?? docs[0]).name || 'The event'
    if (!published) {
      return { ok: true, message: `${eventName} now uses ${courseName}. It’s still a draft, so publish it in the Studio.`, href: null }
    }
    const startsAt = eventStartsAt(published.date ?? undefined)
    const secret = startsAt !== null && isMoreThanWeekAway(startsAt, Date.now())
    return {
      ok: true,
      message: `${eventName} now uses ${courseName}.${secret ? ' The race stays secret until a week before.' : ''}`,
      href: published.slug ? `/events/${published.slug}` : null,
    }
  } catch (error) {
    console.error('Error adding a course to an event:', error)
    return fail('Unable to add the course. Try again.')
  }
}
