// Moves the courses that older events keep themselves to Course documents, and clears what's left on
// the events. It only shows what it would do unless you add --write. The README has the steps.
//
//   npm run move-courses -- [--write]

import { mkdir, writeFile } from 'node:fs/promises'
import { isDeepStrictEqual, parseArgs } from 'node:util'
import { applyMove, OWN_FIELDS, planMove, shownCourses, type CourseDoc, type EventDoc } from './moveCourses.ts'
import { checkEnv, dataset, request, token } from './sanityApi.ts'

const { values: options } = parseArgs({ options: { write: { type: 'boolean', default: false } } })

interface Data {
  events: (EventDoc & { _rev: string })[]
  courses: CourseDoc[]
  raw: unknown[]
}

const load = async (): Promise<Data> => {
  const query = `{
    "events": *[_type == "event" && !(_id in path("versions.**"))]{ _id, _rev, name, date, course, ${OWN_FIELDS.join(', ')} },
    "courses": *[_type == "course" && !(_id in path("drafts.**")) && !(_id in path("versions.**"))],
    "raw": *[_type in ["event", "course"]]
  }`
  const { result } = await request<{ result: Data }>(`query/${dataset}?perspective=raw`, { query })
  return result
}

async function main() {
  checkEnv(options.write)

  const { events, courses, raw } = await load()
  const plan = planMove(events)
  for (const course of plan.courses) {
    const races = plan.events.filter(({ courseId }) => courseId === course._id).map(({ event }) => event.name)
    const details = [course.courseType, course.difficulty, course.feature].filter(Boolean).join(', ')
    console.log(`Course "${course.name}"${details && ` (${details})`} for ${[...new Set(races)].join(', ')}`)
  }
  console.log('')
  for (const note of plan.notes) console.log(note)
  for (const problem of plan.problems) console.error(`Problem: ${problem}`)
  if (plan.problems.length > 0) throw new Error('Nothing was written. Fix the problems above first.')
  if (plan.events.length === 0) return console.log('There’s nothing to move.')

  const before = shownCourses(events, courses)
  if (!isDeepStrictEqual(shownCourses(applyMove(events, plan), [...courses, ...plan.courses]), before)) {
    throw new Error('Some races would show a different course. Nothing was written.')
  }
  console.log(`\n${plan.courses.length} new courses and ${plan.events.length} events to change. Every race keeps the course it shows now.`)
  if (!token) console.log('Without a token, unpublished events can’t be seen or changed.')
  if (!options.write) return console.log('This was a dry run. Add --write to save it.')

  await mkdir('backups', { recursive: true })
  const backup = `backups/courses-${new Date().toISOString().replace(/[:.]/g, '-')}.json`
  await writeFile(backup, JSON.stringify(raw, null, 2), { flag: 'wx' })
  console.log(`Saved a backup to ${backup}.`)

  const revisions = new Map(events.map(({ _id, _rev }) => [_id, _rev]))
  await request(`mutate/${dataset}`, {
    mutations: [
      ...plan.courses.map((course) => ({ create: course })),
      ...plan.events.map(({ event, courseId }) => ({
        patch: {
          id: event._id,
          // If someone edits an event in the meantime, none of this is saved.
          ifRevisionID: revisions.get(event._id),
          unset: [...OWN_FIELDS],
          ...(courseId && { set: { course: { _type: 'reference', _ref: courseId } } }),
        },
      })),
    ],
  })

  const saved = await load()
  if (!isDeepStrictEqual(shownCourses(saved.events, saved.courses), before)) {
    throw new Error(`Saved, but some races show a different course. Compare them with ${backup}.`)
  }
  console.log('Saved. Every race shows the same course as before.')
}

main().catch((error) => {
  console.error(`\n${error instanceof Error ? error.message : error}`)
  process.exitCode = 1
})
