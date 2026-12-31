'use client'

import { useState, useTransition } from 'react'
import { COURSE_TYPES, DIFFICULTIES, FEATURE_MAX } from '../../cms/utils/courseOptions'
import type { SanityCourse } from '../lib/sanity'
import type { TrackPoint } from '../utils/gpxParser'
import { saveCourse } from './actions'
import s from './page.module.css'

type Props = {
  name: string
  points: TrackPoint[]
  /** The shared course this is a changed copy of. */
  original?: SanityCourse
  /** What's already known about it. */
  details?: { courseType: string | null; difficulty: string | null; feature: string | null }
  onSaved: (courseId: string, message: string) => void
}

const FIELDS = [
  { key: 'courseType', label: 'Type', options: COURSE_TYPES },
  { key: 'difficulty', label: 'Difficulty', options: DIFFICULTIES },
] as const

/** Saves a course for every organizer, so any race can use it. */
export default function SaveCourse({ name, points, original, details, onSaved }: Props) {
  const [values, setValues] = useState({
    courseType: details?.courseType ?? null,
    difficulty: details?.difficulty ?? null,
    feature: details?.feature ?? '',
  })
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const save = (courseId?: string) => {
    setError(null)
    startTransition(async () => {
      try {
        const result = await saveCourse({ ...values, courseId, name, points })
        if (result.ok) onSaved(result.courseId, result.message)
        else setError(result.message)
      } catch {
        setError('Unable to reach the server. Try again.')
      }
    })
  }

  const races = original?.races.join(', ')

  return (
    <div className={s.addToEvent}>
      <div className={s.colors}>
        {FIELDS.map(({ key, label, options }) => (
          <div key={key} className={`${s.field} ${s.picker}`}>
            <label className={s.label} htmlFor={`course-${key}`}>{label}</label>
            <select
              id={`course-${key}`}
              className={`${s.input} ${s.select}`}
              value={values[key] ?? ''}
              disabled={pending}
              onChange={(e) => setValues({ ...values, [key]: e.target.value || null })}
            >
              <option value="">Not set</option>
              {options.map(({ title, value }) => (
                <option key={value} value={value}>{title}</option>
              ))}
            </select>
          </div>
        ))}
        <div className={`${s.field} ${s.feature}`}>
          <label className={s.label} htmlFor="course-feature">Feature</label>
          <input
            id="course-feature"
            className={s.input}
            value={values.feature}
            maxLength={FEATURE_MAX}
            placeholder="A jump, a hairpin…"
            disabled={pending}
            onChange={(e) => setValues({ ...values, feature: e.target.value })}
          />
        </div>
      </div>
      <p className={s.hint}>
        {!original
          ? 'Save it to add it to events and course votes.'
          : races
            ? `Updating ${original.name} changes it for every race that has it: ${races}.`
            : `No race uses ${original.name} yet.`}
      </p>
      {error && <p className={s.error} role="alert">{error}</p>}
      {original ? (
        <div className={s.cells}>
          <button type="button" className={s.button} disabled={pending} onClick={() => save()}>Save as new</button>
          <button type="button" className={s.primary} disabled={pending} onClick={() => save(original.id)}>
            {pending ? 'Saving…' : 'Update course'}
          </button>
        </div>
      ) : (
        <button type="button" className={s.primary} disabled={pending} onClick={() => save()}>
          {pending ? 'Saving…' : 'Save course'}
        </button>
      )}
    </div>
  )
}
