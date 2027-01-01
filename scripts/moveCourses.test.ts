import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyMove, planMove, shownCourses, type EventDoc } from './moveCourses.ts'

const map = (file: string) => ({ _type: 'file', asset: { _type: 'reference', _ref: `file-${file}-gpx` } })
const circle = { map: map('circle'), courseType: 'technical', difficulty: 'easy' }
const events: EventDoc[] = [
  { _id: 'c2', name: 'Circle 2', date: '2025-05-21', ...circle },
  { _id: 'c1', name: 'Circle 1', date: '2025-05-07', ...circle },
  { _id: 'wrench', name: 'Wrench', date: '2025-05-19', map: map('wrench'), difficulty: 'medium' },
  { _id: 'troy', name: 'Troy', date: '2025-11-26' },
]

test('makes a course for each race, and one for races that had the same', () => {
  const plan = planMove(events)
  assert.deepEqual(plan.courses, [
    { _id: 'course-c1', _type: 'course', name: 'Circle', ...circle },
    { _id: 'course-wrench', _type: 'course', name: 'Wrench', map: map('wrench'), difficulty: 'medium' },
  ])
  assert.deepEqual(
    plan.events.map(({ event, courseId }) => [event._id, courseId]),
    [['c1', 'course-c1'], ['c2', 'course-c1'], ['wrench', 'course-wrench']],
  )
  assert.deepEqual([plan.notes, plan.problems], [[], []])
})

test('every race shows the same course as before, and running it again does nothing', () => {
  const plan = planMove(events)
  const after = applyMove(events, plan)
  assert.deepEqual(shownCourses(after, plan.courses), shownCourses(events, []))
  assert.equal(Object.keys(shownCourses(events, [])).length, 3)
  assert.deepEqual(planMove(after), { courses: [], events: [], notes: [], problems: [] })
})

test('the same file with other details is another course', () => {
  const plan = planMove([events[0], { ...events[1], difficulty: 'hard' }])
  assert.deepEqual(plan.courses.map(({ name, difficulty }) => [name, difficulty]), [['Circle 1', 'hard'], ['Circle 2', 'easy']])
})

test('a race that already has a course keeps it', () => {
  const plan = planMove([{ ...events[2], course: { _ref: 'picked' } }])
  assert.deepEqual(plan.courses, [])
  assert.equal(plan.events[0].courseId, null)
  assert.deepEqual(applyMove([{ ...events[2], course: { _ref: 'picked' } }], plan)[0].course, { _ref: 'picked' })
})

test('says what can’t be moved', () => {
  const noMap = planMove([{ _id: 'badkat', name: 'Badkat', difficulty: 'easy' }])
  assert.deepEqual([noMap.courses, noMap.events.length], [[], 1])
  assert.match(noMap.notes[0], /Badkat.*difficulty easy/)
  assert.match(planMove([{ ...events[2], length: 1000 }]).notes[0], /1000 ft was typed in/)
})

test('an open draft moves too, unless it changes the course', () => {
  const draft = { ...events[2], _id: 'drafts.wrench', name: 'The Wrench' }
  const plan = planMove([draft, events[2]])
  assert.deepEqual(plan.courses.map(({ _id, name }) => [_id, name]), [['course-wrench', 'The Wrench']])
  assert.deepEqual(plan.events.map(({ event }) => event._id), ['wrench', 'drafts.wrench'])
  assert.match(planMove([events[2], { ...draft, difficulty: 'hard' }]).problems[0], /aren't published/)
})
