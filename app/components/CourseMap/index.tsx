'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import type { TrackPoint } from '../../utils/gpxParser'
import CoursePlan, { flattenCourse } from './CoursePlan'
import {
  COURSE_STYLE,
  DEFAULT_PITCH,
  DEGREES_PER_MS,
  MAPBOX_TOKEN,
  courseCamera,
  drawCourse,
  followSize,
  type CourseColors,
} from './course'
import { useTurn } from './useTurn'
import s from './index.module.css'

type Props = {
  /** Null while loading. */
  points: TrackPoint[] | null
  colors: CourseColors
  /** The small map on an event page. It turns by itself, but can't be moved. */
  mini?: boolean
}

/** A course on a slowly turning 3D map. */
export default function CourseMap({ points, colors, mini = false }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  // Set once its style has loaded.
  const [map, setMap] = useState<mapboxgl.Map | null>(null)
  const [fitted, setFitted] = useState<TrackPoint[] | null>(null)

  useEffect(() => {
    if (!containerRef.current || !MAPBOX_TOKEN) return
    mapboxgl.accessToken = MAPBOX_TOKEN
    const instance = new mapboxgl.Map({
      container: containerRef.current,
      style: COURSE_STYLE,
      center: [-73.9467, 40.6945],
      zoom: 15,
      pitch: DEFAULT_PITCH,
      interactive: !mini,
      scrollZoom: false,
      antialias: true,
    })
    instance.on('load', () => setMap(instance))
    const stopFollowing = followSize(instance)
    return () => {
      stopFollowing()
      setMap(null)
      instance.remove()
    }
  }, [mini])

  useEffect(() => {
    if (map && points) drawCourse(map, points, colors)
  }, [map, points, colors])

  useEffect(() => {
    if (!map || !points?.length) return
    const { clientWidth, clientHeight } = map.getContainer()
    map.jumpTo(courseCamera(points, clientWidth, clientHeight, mini ? 0.75 : 0.55))
    setFitted(points)
  }, [map, points, mini])

  useTurn(map, DEGREES_PER_MS)

  const ready = Boolean(points && fitted === points)
  // Drawn flat until the map is up, which can take a few seconds.
  const plan = useMemo(() => (points && !ready ? flattenCourse(points) : null), [points, ready])

  return (
    <div className={`${s.course} ${mini ? s.mini : s.full}`} aria-busy={!ready}>
      {!ready && <div className={s.paper}>{plan && <CoursePlan shape={plan} className={s.plan} />}</div>}
      <div className={`${s.reveal} ${ready ? s.ready : ''}`}>
        {/* Mapbox adds its own classes to this one, so it can't have any that change. */}
        <div ref={containerRef} className={s.map} />
      </div>
    </div>
  )
}
