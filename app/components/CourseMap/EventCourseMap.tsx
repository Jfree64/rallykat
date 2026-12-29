'use client'

import { useEffect, useState } from 'react'
import { parseGPX, type TrackPoint } from '../../utils/gpxParser'
import { DEFAULT_COLORS, type CourseColors } from './course'
import CourseMap from '.'
import s from './index.module.css'

/** The course map on an event page. */
export default function EventCourseMap({ url }: { url?: string }) {
  const [points, setPoints] = useState<TrackPoint[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [colors, setColors] = useState<CourseColors>(DEFAULT_COLORS)

  // Mapbox can't read CSS variables. The page's ink is on <html> too: see [data-ink] in globals.css.
  useEffect(() => {
    const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim()
    if (ink) setColors({ start: ink, end: ink })
  }, [])

  useEffect(() => {
    if (!url) return
    let cancelled = false
    setPoints(null)
    setError(null)
    fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(`Failed to load GPX file: ${response.status}`)
        return response.text()
      })
      .then((gpx) => {
        if (!cancelled) setPoints(parseGPX(gpx))
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      })
    return () => {
      cancelled = true
    }
  }, [url])

  if (!url || error) {
    return (
      <div className={`${s.course} ${s.mini} ${s.message}`}>
        <p>{error ? `Error loading track: ${error}` : 'No course map yet'}</p>
      </div>
    )
  }
  return <CourseMap points={points} colors={colors} mini />
}
