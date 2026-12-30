'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import mapboxgl, { type GeoJSONSource, type MapMouseEvent, type MapTouchEvent } from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { MAPBOX_TOKEN, courseCamera, drawCourse, followSize, toLine, type CourseColors } from '../components/CourseMap/course'
import { calculateDistanceFeet, type TrackPoint } from '../utils/gpxParser'
import Mark from './Mark'
import Panel from './Panel'
import PlaceSearch from './PlaceSearch'
import Readout from './Readout'
import Ruler from './Ruler'
import { closeLoop, storeDraft, type CourseDraft } from './savedCourses'
import Tape from './Tape'
import { useConfirm } from './useConfirm'
import s from './page.module.css'

const SATELLITE_STYLE = 'mapbox://styles/mapbox/satellite-streets-v12'
const WILLOUGHBY_PLAYGROUND: [number, number] = [-73.9467, 40.6945]
const START_ZOOM = 18.5

// How close a press has to be to grab something, in pixels.
const MOUSE_REACH = 10
const TOUCH_REACH = 22
const DRAG_THRESHOLD = 4
// Lines shorter than this on screen have no midpoint handle, so handles don't pile up.
const MIN_MIDPOINT_GAP = 48
// Browsers follow a tap with fake mouse events.
const TOUCH_ECHO_MS = 700

type Drawing = Pick<CourseDraft, 'points' | 'closed'>
type Handle = { kind: 'point' | 'midpoint'; index: number }
type PressEvent = MapMouseEvent | MapTouchEvent

const replaceAt = (points: TrackPoint[], index: number, point: TrackPoint) =>
  points.map((p, i) => (i === index ? point : p))
const insertAt = (points: TrackPoint[], index: number, point: TrackPoint) => [
  ...points.slice(0, index),
  point,
  ...points.slice(index),
]
const removeAt = ({ points, closed }: Drawing, index: number): Drawing => {
  const rest = points.filter((_, i) => i !== index)
  return { points: rest, closed: closed && rest.length > 2 }
}

const isTouch = (e: PressEvent): e is MapTouchEvent => e.type.startsWith('touch')

/** Midpoints of the lines that are long enough on screen, keyed by the point before them. */
function midpoints(map: mapboxgl.Map, drawing: Drawing): { index: number; point: TrackPoint }[] {
  const line = closeLoop(drawing)
  return line.slice(1).flatMap((to, index) => {
    const from = line[index]
    if (map.project([from.lon, from.lat]).dist(map.project([to.lon, to.lat])) < MIN_MIDPOINT_GAP) return []
    return [{ index, point: { lat: (from.lat + to.lat) / 2, lon: (from.lon + to.lon) / 2 } }]
  })
}

/** The closest handle to a press. Points win over midpoints. */
function handleAt(map: mapboxgl.Map, drawing: Drawing, at: mapboxgl.Point, reach: number): Handle | null {
  const closest = (candidates: { index: number; point: TrackPoint }[], kind: Handle['kind']): Handle | null => {
    let best: Handle | null = null
    let bestDistance = reach
    for (const { index, point } of candidates) {
      const distance = map.project([point.lon, point.lat]).dist(at)
      if (distance > bestDistance) continue
      best = { kind, index }
      bestDistance = distance
    }
    return best
  }
  return (
    closest(drawing.points.map((point, index) => ({ index, point })), 'point') ??
    closest(midpoints(map, drawing), 'midpoint')
  )
}

function handleFeatures(map: mapboxgl.Map, drawing: Drawing, selected: number | null): GeoJSON.FeatureCollection {
  const feature = (p: TrackPoint, role: string): GeoJSON.Feature => ({
    type: 'Feature',
    properties: { role },
    geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
  })
  return {
    type: 'FeatureCollection',
    features: [
      ...midpoints(map, drawing).map(({ point }) => feature(point, 'midpoint')),
      ...drawing.points.map((p, i) => feature(p, i === selected ? 'selected' : i === 0 ? 'start' : 'point')),
    ],
  }
}

type Props = {
  initial: CourseDraft
  /** Where to begin a new course. */
  start: [number, number] | null
  colors: CourseColors
  onDone: (draft: CourseDraft) => void
  onCancel: () => void
}

/** Draws or changes a course on satellite imagery, one point at a time. */
export default function DrawMode({ initial, start, colors, onDone, onCancel }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<mapboxgl.Map | null>(null)
  const [name, setName] = useState(initial.name)
  const [history, setHistory] = useState<{ past: Drawing[]; now: Drawing; future: Drawing[] }>({
    past: [],
    now: { points: initial.points, closed: initial.closed },
    future: [],
  })
  // The drawing mid-drag, before it's a step in the history.
  const [dragged, setDragged] = useState<Drawing | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [confirm, dialog] = useConfirm()

  const drawing = dragged ?? history.now
  const { points, closed } = drawing
  const feet = Math.round(calculateDistanceFeet(closeLoop(drawing)))
  const changed = history.past.length > 0 || name !== initial.name

  const commit = (next: Drawing) => {
    setHistory(({ past, now }) => ({ past: [...past, now], now: next, future: [] }))
    setDragged(null)
    setSelected(null)
  }
  const undo = () => {
    setHistory(({ past, now, future }) =>
      past.length ? { past: past.slice(0, -1), now: past[past.length - 1], future: [now, ...future] } : { past, now, future },
    )
    setSelected(null)
  }
  const redo = () => {
    setHistory(({ past, now, future }) =>
      future.length ? { past: [...past, now], now: future[0], future: future.slice(1) } : { past, now, future },
    )
    setSelected(null)
  }
  const toggleLoop = () => {
    if (points.length > 2) commit({ points, closed: !closed })
  }
  const clear = () => {
    if (points.length) commit({ points: [], closed: false })
  }
  const removePoint = () => {
    if (selected !== null) commit(removeAt(drawing, selected))
  }

  // For the map's listeners, which are only added once.
  const latest = useRef({ drawing, selected, commit })
  useLayoutEffect(() => {
    latest.current = { drawing, selected, commit }
  })

  // Survives a reload. The page clears it when drawing ends.
  useEffect(() => {
    if (changed) storeDraft({ ...initial, ...history.now, name })
  }, [changed, history.now, name, initial])

  useEffect(() => {
    const container = containerRef.current
    if (!container || !MAPBOX_TOKEN) return
    mapboxgl.accessToken = MAPBOX_TOKEN
    const instance = new mapboxgl.Map({
      container,
      style: SATELLITE_STYLE,
      ...(initial.points.length > 1
        ? courseCamera(initial.points, container.clientWidth, container.clientHeight, 0.7)
        : { center: start ?? WILLOUGHBY_PLAYGROUND, zoom: START_ZOOM }),
      maxZoom: 21,
      // Straight down with north up, so points land where they look like they will.
      pitch: 0,
      dragRotate: false,
      touchPitch: false,
      doubleClickZoom: false,
      locale: { 'Map.Title': 'Course map' },
    })
    instance.touchZoomRotate.disableRotation()
    instance.keyboard.disableRotation()
    instance.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-left')
    instance.addControl(new mapboxgl.GeolocateControl({ fitBoundsOptions: { maxZoom: START_ZOOM } }), 'top-left')
    instance.getCanvas().style.cursor = 'crosshair'
    instance.on('load', () => setMap(instance))
    const stopFollowing = followSize(instance)
    return () => {
      stopFollowing()
      setMap(null)
      instance.remove()
    }
    // Only where it starts. Later changes are drawn below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Layers, bottom to top: outline, course, line to the cursor, handles.
  useEffect(() => {
    if (!map) return
    map.addSource('next', { type: 'geojson', data: toLine([]) })
    map.addSource('outline', { type: 'geojson', data: toLine([]) })
    map.addSource('handles', { type: 'geojson', data: toLine([]) })
    map.addLayer({
      id: 'outline',
      type: 'line',
      source: 'outline',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-width': 9, 'line-color': '#000', 'line-opacity': 0.55 },
    })
    drawCourse(map, [], colors, 5)
    map.addLayer({
      id: 'next',
      type: 'line',
      source: 'next',
      paint: { 'line-width': 2, 'line-color': '#fff', 'line-dasharray': [2, 2] },
    })
    map.addLayer({
      id: 'handles',
      type: 'circle',
      source: 'handles',
      paint: {
        'circle-radius': ['match', ['get', 'role'], 'midpoint', 4, 'selected', 9, 'start', 8, 6],
        'circle-color': ['match', ['get', 'role'], 'selected', '#dc1fd0', 'start', '#78ff5a', '#fff'],
        'circle-opacity': ['match', ['get', 'role'], 'midpoint', 0.6, 1],
        'circle-stroke-width': 2,
        'circle-stroke-color': '#000',
        'circle-stroke-opacity': ['match', ['get', 'role'], 'midpoint', 0.4, 1],
      },
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map])

  useEffect(() => {
    if (!map) return
    const line = closeLoop({ points, closed })
    drawCourse(map, line, colors, 5)
    map.getSource<GeoJSONSource>('outline')?.setData(toLine(line))
    map.getSource<GeoJSONSource>('next')?.setData(toLine([]))
    const drawHandles = () =>
      map.getSource<GeoJSONSource>('handles')?.setData(handleFeatures(map, { points, closed }, selected))
    drawHandles()
    map.on('zoomend', drawHandles)
    return () => {
      map.off('zoomend', drawHandles)
    }
  }, [map, points, closed, selected, colors])

  useEffect(() => {
    if (!map) return
    const canvas = map.getCanvas()
    let lastTouch = -Infinity
    // The current press grabbed a handle, so the click that follows it isn't a new point.
    let grabbed = false
    let endDrag: (() => void) | null = null

    const isEcho = (e: PressEvent) => !isTouch(e) && e.originalEvent.timeStamp - lastTouch < TOUCH_ECHO_MS

    const press = (e: PressEvent) => {
      if (isEcho(e)) return
      endDrag?.()
      grabbed = false
      const touch = isTouch(e)
      if (touch) lastTouch = e.originalEvent.timeStamp
      if (touch ? e.points.length > 1 : e.originalEvent.button !== 0) return

      const { drawing } = latest.current
      const handle = handleAt(map, drawing, e.point, touch ? TOUCH_REACH : MOUSE_REACH)
      if (!handle) return
      grabbed = true
      e.preventDefault() // Stops the map from panning.

      let { index } = handle
      let base = drawing
      if (handle.kind === 'midpoint') {
        const middle = midpoints(map, drawing).find((m) => m.index === index)
        if (!middle) return
        index += 1
        base = { ...drawing, points: insertAt(drawing.points, index, middle.point) }
      }
      const origin = map.project([base.points[index].lon, base.points[index].lat])
      let next: Drawing | null = null

      const move = (moved: PressEvent) => {
        if (isTouch(moved)) lastTouch = moved.originalEvent.timeStamp
        const offset = moved.point.sub(e.point)
        if (!next && offset.mag() < DRAG_THRESHOLD) return
        const { lat, lng } = map.unproject(origin.add(offset))
        next = { ...base, points: replaceAt(base.points, index, { lat, lon: lng }) }
        setDragged(next)
      }
      const stop = () => {
        map.off('mousemove', move)
        map.off('touchmove', move)
        window.removeEventListener('mouseup', release)
        window.removeEventListener('touchend', release)
        window.removeEventListener('touchcancel', cancel)
        endDrag = null
      }
      const cancel = () => {
        stop()
        setDragged(null)
      }
      const release = (up: Event) => {
        stop()
        if (up.type === 'touchend') lastTouch = up.timeStamp
        const { commit, selected } = latest.current
        if (next) return commit(next)
        const loops = handle.kind === 'point' && index === 0 && !drawing.closed && drawing.points.length > 2
        if (loops) return commit({ ...drawing, closed: true })
        if (handle.kind === 'midpoint') commit(base)
        setSelected(selected === index && handle.kind === 'point' ? null : index)
      }
      endDrag = cancel
      map.on('mousemove', move)
      map.on('touchmove', move)
      window.addEventListener('mouseup', release)
      window.addEventListener('touchend', release)
      window.addEventListener('touchcancel', cancel)
    }

    const click = (e: MapMouseEvent) => {
      if (grabbed) return
      const { drawing, commit } = latest.current
      if (drawing.closed) return setSelected(null)
      commit({ ...drawing, points: [...drawing.points, { lat: e.lngLat.lat, lon: e.lngLat.lng }] })
    }

    const remove = (e: MapMouseEvent) => {
      if (isEcho(e)) return // A long press on a phone.
      const { drawing, commit } = latest.current
      const handle = handleAt(map, drawing, e.point, MOUSE_REACH)
      if (handle?.kind === 'point') commit(removeAt(drawing, handle.index))
    }

    const showNext = (to: TrackPoint | null) => {
      const { points, closed } = latest.current.drawing
      const from = points[points.length - 1]
      map.getSource<GeoJSONSource>('next')?.setData(toLine(from && to && !closed ? [from, to] : []))
    }
    const hover = (e: MapMouseEvent) => {
      if (endDrag || isEcho(e)) return
      const handle = handleAt(map, latest.current.drawing, e.point, MOUSE_REACH)
      canvas.style.cursor = handle ? 'pointer' : latest.current.drawing.closed ? '' : 'crosshair'
      showNext(handle ? null : { lat: e.lngLat.lat, lon: e.lngLat.lng })
    }
    const leave = () => showNext(null)

    map.on('mousedown', press)
    map.on('touchstart', press)
    map.on('click', click)
    map.on('contextmenu', remove)
    map.on('mousemove', hover)
    map.on('mouseout', leave)
    return () => {
      endDrag?.()
      map.off('mousedown', press)
      map.off('touchstart', press)
      map.off('click', click)
      map.off('contextmenu', remove)
      map.off('mousemove', hover)
      map.off('mouseout', leave)
    }
  }, [map])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Leave typing and the dialog alone.
      if (e.target instanceof HTMLInputElement || (e.target as Element).closest?.('dialog')) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault()
        removePoint()
      } else if (e.key === 'Escape') {
        setSelected(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const cancel = async () => {
    if (!changed || (await confirm('Discard this drawing?', 'Discard', 'Keep it'))) onCancel()
  }

  return (
    <>
      <div className={`${s.stage} ${s.drawStage}`}>
        <div ref={containerRef} className={s.drawMap} />
        <Ruler map={map} origin={points[0] ?? null} />
      </div>

      <Panel
        title={initial.savedId || initial.eventId || initial.courseId ? 'Edit course' : 'Draw a course'}
        tabs={{ current: 'draw', courses: cancel }}
        focusOnMount
        footer={
          <div className={s.cells}>
            <button type="button" className={s.button} onClick={cancel}>Cancel</button>
            <button
              type="button"
              className={s.primary}
              disabled={points.length < 2}
              onClick={() => onDone({ ...initial, points, closed, name })}
            >
              Done
            </button>
          </div>
        }
      >
        <div className={s.live}>
          <Readout value={feet} unit="ft" live>
            <Tape length={feet} colors={colors} />
          </Readout>
          <p className={s.hint}>
            {points.length < 2
              ? 'Click or tap the map to add points.'
              : closed
                ? 'Drag a point to move it, or the dot between two points to add a bend.'
                : 'Keep adding points. Pick the green one to close the loop.'}
          </p>
        </div>

        {/* These turn themselves off, and a button that's really disabled would drop the focus. */}
        <div className={`${s.cells} ${s.tools}`}>
          <button type="button" className={s.button} aria-disabled={!history.past.length} onClick={undo}>Undo</button>
          <button type="button" className={s.button} aria-disabled={!history.future.length} onClick={redo}>Redo</button>
          <button type="button" className={s.button} aria-disabled={points.length < 3} onClick={toggleLoop}>
            {closed ? 'Open loop' : 'Close loop'}
          </button>
          {selected !== null ? (
            <button type="button" className={s.button} onClick={removePoint}>Delete point</button>
          ) : (
            <button type="button" className={s.button} aria-disabled={!points.length} onClick={clear}>Clear</button>
          )}
        </div>

        <PlaceSearch map={map} />

        <div className={s.field}>
          <label className={s.label} htmlFor="course-name">Name</label>
          <input
            id="course-name"
            className={s.input}
            value={name}
            maxLength={100}
            placeholder="New course"
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <Mark points={points} />
      </Panel>
      {dialog}
    </>
  )
}
