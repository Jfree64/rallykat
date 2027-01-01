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
  /** How long `points` is, in feet. */
  measured: number
  /** Set when it's a shared course, so only its details can have changed. */
  course?: SanityCourse
  /** The shared course this is a changed copy of. */
  original?: SanityCourse
  onSaved: (courseId: string, message: string) => void
}

const PICKERS = [
  { key: 'courseType', label: 'Type', options: COURSE_TYPES },
  { key: 'difficulty', label: 'Difficulty', options: DIFFICULTIES },
] as const

const inFeet = (length: number) => `${length.toLocaleString('en-US')} ft`

/** Changes a shared course's details, or saves a course for every organizer, so any race can use it. */
export default function SaveCourse({ name, points, measured, course, original, onSaved }: Props) {
  const known = course ?? original
  const before = {
    courseType: known?.courseType ?? null,
    difficulty: known?.difficulty ?? null,
    feature: known?.feature ?? '',
    // Typed in for the line as it was, so a changed copy starts without it.
    length: course?.length ?? null,
  }
  const [values, setValues] = useState(before)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const details = { ...values, feature: values.feature.trim() }
  const changed = (Object.keys(before) as (keyof typeof before)[]).some((key) => details[key] !== before[key])

  const save = (courseId?: string) => {
    setError(null)
    startTransition(async () => {
      try {
        const result = await saveCourse({ ...details, courseId, name, points: course ? undefined : points })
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
        {PICKERS.map(({ key, label, options }) => (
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
        <div className={`${s.field} ${s.wideField}`}>
          <label className={s.label} htmlFor="course-length">Length (feet)</label>
          <input
            id="course-length"
            className={s.input}
            inputMode="numeric"
            maxLength={7}
            value={values.length?.toLocaleString('en-US') ?? ''}
            placeholder={`${measured.toLocaleString('en-US')}, measured from the map`}
            disabled={pending}
            onChange={(e) => {
              const digits = e.target.value.replace(/\..*|\D/g, '')
              setValues({ ...values, length: digits ? Number(digits) : null })
            }}
          />
        </div>
        <div className={`${s.field} ${s.wideField}`}>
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
      {!course && (
        <p className={s.hint}>
          {!original
            ? 'Save it to add it to events and course votes.'
            : races
              ? `Updating ${original.name} changes it for every race that has it: ${races}.`
              : `No race uses ${original.name} yet.`}
          {original?.length && ` Its length was typed in as ${inFeet(original.length)}. Type it in again if that’s still right.`}
        </p>
      )}
      {error && <p className={s.error} role="alert">{error}</p>}
      {course ? (
        <button type="button" className={s.primary} disabled={pending || !changed} onClick={() => save(course.id)}>
          {pending ? 'Saving…' : 'Save changes'}
        </button>
      ) : original ? (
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
