// Decides what move-courses.ts writes. Kept apart from the reading and writing so it can be tested.

/** What an event used to keep about its course. */
export const OWN_FIELDS = ['map', 'length', 'courseType', 'difficulty', 'feature'] as const

interface CourseFields {
  map?: { _type?: string; asset?: { _type?: string; _ref: string } } | null
  courseType?: string | null
  difficulty?: string | null
  feature?: string | null
}

export interface EventDoc extends CourseFields {
  /** Starts with "drafts." for changes that aren't published. */
  _id: string
  name?: string | null
  date?: string | null
  length?: number | null
  course?: { _ref: string } | null
}

export interface CourseDoc extends CourseFields {
  _id: string
  _type: 'course'
  name: string
}

export interface Plan {
  courses: CourseDoc[]
  /** Each event to clear, and the course it gets unless it has one. */
  events: { event: EventDoc; courseId: string | null }[]
  /** Things to know, none of which stop the rest. */
  notes: string[]
  /** Reasons not to write anything. */
  problems: string[]
}

const baseId = (id: string) => id.replace(/^drafts\./, '')
const isDraft = (id: string) => id.startsWith('drafts.')
const has = (value: unknown) => value !== undefined && value !== null

/** The same for events whose courses are exactly the same. */
const fingerprint = ({ map, courseType, difficulty, feature }: CourseFields) =>
  JSON.stringify([map?.asset?._ref, courseType, difficulty, feature].map((value) => value ?? null))

/** The words every name starts with, such as "Circle" for "Circle 1" and "Circle 2". Otherwise the first name. */
function sharedName(names: string[]): string {
  const [first, ...rest] = names.map((name) => name.split(' '))
  const end = first.findIndex((word, i) => rest.some((words) => words[i] !== word))
  return (end > 0 ? first.slice(0, end) : first).join(' ')
}

export function planMove(docs: EventDoc[]): Plan {
  const plan: Plan = { courses: [], events: [], notes: [], problems: [] }
  const nameOf = (event: EventDoc) => event.name?.trim() || 'Untitled'
  const published = new Map(docs.filter((doc) => !isDraft(doc._id)).map((doc) => [doc._id, doc]))
  const groups = new Map<string, EventDoc[]>()

  // Oldest first, so a shared course is named after the first race that had it. A draft comes after
  // what's published.
  const sorted = [...docs].sort(
    (a, b) => (a.date ?? '').localeCompare(b.date ?? '') || Number(isDraft(a._id)) - Number(isDraft(b._id)),
  )
  for (const event of sorted.filter((doc) => OWN_FIELDS.some((field) => has(doc[field])))) {
    const name = nameOf(event)
    const live = isDraft(event._id) ? published.get(baseId(event._id)) : undefined

    if (event.course) {
      plan.events.push({ event, courseId: null })
      plan.notes.push(`${name}: already has a course, so its old copy is only cleared.`)
    } else if (!event.map?.asset) {
      plan.events.push({ event, courseId: null })
      const lost = OWN_FIELDS.filter((field) => field !== 'map' && has(event[field])).map((field) => `${field} ${event[field]}`)
      plan.notes.push(`${name}: there's no map to make a course from, so this is cleared: ${lost.join(', ') || 'an empty map'}.`)
    } else if (live && !live.course && fingerprint(live) !== fingerprint(event)) {
      plan.problems.push(`${name}: its course has changes that aren't published. Publish or discard them first.`)
    } else {
      if (has(event.length) && !isDraft(event._id)) {
        plan.notes.push(
          `${name}: ${event.length} ft was typed in, but the site shows what it measures from the map. Type it in on /map if it should show instead.`,
        )
      }
      const key = fingerprint(event)
      groups.set(key, [...(groups.get(key) ?? []), event])
    }
  }

  for (const events of groups.values()) {
    const [{ map, courseType, difficulty, feature }] = events
    const names = new Map(events.map((event) => [baseId(event._id), nameOf(event)]))
    const course: CourseDoc = {
      // Always the same, so running it twice can't make two.
      _id: `course-${baseId(events[0]._id)}`,
      _type: 'course',
      name: sharedName([...names.values()]),
      map,
      ...(courseType && { courseType }),
      ...(difficulty && { difficulty }),
      ...(feature && { feature }),
    }
    plan.courses.push(course)
    plan.events.push(...events.map((event) => ({ event, courseId: course._id })))
  }
  return plan
}

/** What the events look like once the plan is carried out. */
export function applyMove(docs: EventDoc[], { events }: Plan): EventDoc[] {
  const moves = new Map(events.map(({ event, courseId }) => [event._id, courseId]))
  return docs.map((doc) => {
    if (!moves.has(doc._id)) return doc
    const { _id, name, date, course } = doc
    const courseId = moves.get(_id)
    return { _id, name, date, course: courseId ? { _ref: courseId } : course }
  })
}

/** The course the site shows for each event that has a map, before or after the move. */
export function shownCourses(docs: EventDoc[], courses: CourseDoc[]): Record<string, string> {
  const byId = new Map(courses.map((course) => [course._id, course]))
  return Object.fromEntries(
    docs.flatMap((doc) => {
      const course = doc.course ? byId.get(doc.course._ref) : doc
      return course?.map?.asset ? [[doc._id, fingerprint(course)]] : []
    }),
  )
}
