import { useDeferredValue, useMemo } from 'react'
import { flattenCourse } from '../components/CourseMap/CoursePlan'
import type { TrackPoint } from '../utils/gpxParser'
import s from './page.module.css'

// It's drawn many times over, so uploads with thousands of points are thinned out.
const MAX_POINTS = 150
const COPIES = 26
const STEP = 5

/** Fills whatever is left of the console with the course, slid along and traced again and again. */
export default function Mark({ points }: { points: TrackPoint[] }) {
  const drawn = useDeferredValue(points)
  const path = useMemo(() => {
    const every = Math.ceil(drawn.length / MAX_POINTS)
    const shape = flattenCourse(every > 1 ? drawn.filter((_, i) => i % every === 0) : drawn)
    return shape && `M${shape.map(([x, y]) => `${x} ${y}`).join('L')}`
  }, [drawn])

  return (
    <div className={s.mark} aria-hidden="true">
      {path && (
        <svg viewBox="0 -4 100 108" focusable="false">
          {Array.from({ length: COPIES }, (_, i) => (
            <path key={i} d={path} transform={`translate(${(i - (COPIES - 1) / 2) * STEP})`} />
          ))}
        </svg>
      )}
    </div>
  )
}
