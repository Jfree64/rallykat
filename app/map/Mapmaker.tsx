'use client'

import dynamic from 'next/dynamic'
import { useEffect, useMemo, useState, type ChangeEvent } from 'react'
import Fit from '../components/acid/Fit'
import { measure } from '../components/acid/fitText'
import CourseMap from '../components/CourseMap'
import { DEFAULT_COLORS, courseCamera } from '../components/CourseMap/course'
import type { SanityEventMapItem } from '../lib/sanity'
import { flattenCourse, type CourseShape } from '../utils/courseShape'
import { buildGPX, calculateDistanceFeet, courseFileName, parseGPX, type TrackPoint } from '../utils/gpxParser'
import AddToEvent from './AddToEvent'
import ColorFields from './ColorFields'
import CourseIndex, { type IndexItem } from './CourseIndex'
import Panel from './Panel'
import Readout from './Readout'
import {
  closeLoop,
  loadCourses,
  loadDraft,
  openLoop,
  storeCourses,
  storeDraft,
  type CourseDraft,
  type SavedCourse,
} from './savedCourses'
import Tape from './Tape'
import { useConfirm } from './useConfirm'
import s from './page.module.css'

const DrawMode = dynamic(() => import('./DrawMode'), { ssr: false })
const VideoMode = dynamic(() => import('./VideoMode'), { ssr: false })

type Mode = { name: 'view' } | { name: 'draw'; draft: CourseDraft } | { name: 'video' }

interface CourseOption {
  /** Unique across saved courses and events. */
  key: string
  group: string
  name: string
  saved?: SavedCourse
  event?: SanityEventMapItem
}

const SAVED_GROUP = 'Your courses'
const VIEW: Mode = { name: 'view' }

const titleCase = (text: string) =>
  text.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/(^|\s)\w/g, (c) => c.toUpperCase())

const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

function downloadGPX(name: string, points: TrackPoint[]) {
  const url = URL.createObjectURL(new Blob([buildGPX(name, points)], { type: 'application/gpx+xml' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${courseFileName(name)}.gpx`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

// How much of a name fits on one line over the map, in em. Longer ones get two lines, however
// small that makes them.
const WIDE = 11.5
const NARROW = 7.5
const lineWidth = (name: string, oneLine: number) => Math.max(oneLine, measure(name).em * 0.62)

type Props = {
  /** Drawings of the race courses, by event. */
  shapes: Record<string, CourseShape>
}

export default function Mapmaker({ shapes }: Props) {
  const [mode, setMode] = useState<Mode>(VIEW)
  // Not on the first load, when the focus belongs at the top of the page.
  const [switched, setSwitched] = useState(false)
  const [colors, setColors] = useState(DEFAULT_COLORS)
  const [events, setEvents] = useState<SanityEventMapItem[]>([])
  const [saved, setSaved] = useState<SavedCourse[]>([])
  const [selectedKey, setSelectedKey] = useState('')
  const [eventPoints, setEventPoints] = useState<Record<string, TrackPoint[]>>({})
  const [error, setError] = useState<string | null>(null)
  const [hasDraft, setHasDraft] = useState(false)
  const [confirm, dialog] = useConfirm()

  useEffect(() => {
    setSaved(loadCourses())
    setHasDraft(Boolean(loadDraft()))
    fetch('/api/gpx-files')
      .then((response) => response.json())
      .then((data) => {
        if (!Array.isArray(data.items)) throw new Error('Unable to load the race courses.')
        setEvents(data.items)
      })
      .catch((err: unknown) => setError(message(err)))
  }, [])

  const options = useMemo<CourseOption[]>(() => {
    const byName = (a: CourseOption, b: CourseOption) => a.name.localeCompare(b.name)
    const mine = saved.map((course) => ({ key: `saved:${course.id}`, group: SAVED_GROUP, name: course.name, saved: course }))
    const races = events.map((event) => ({
      key: `event:${event.id}`,
      group: event.seriesName ? titleCase(event.seriesName) : 'Other',
      name: event.eventName || 'Untitled',
      event,
    }))
    return [...mine.sort(byName), ...races.sort((a, b) => a.group.localeCompare(b.group) || byName(a, b))]
  }, [saved, events])

  const index = useMemo<IndexItem[]>(
    () =>
      options.map(({ key, group, name, saved: course, event }) => ({
        key,
        group,
        name,
        shape: course ? flattenCourse(course.points) : ((event && shapes[event.id]) ?? null),
      })),
    [options, shapes],
  )
  // Start on a race, once they load.
  const selected = options.find((o) => o.key === selectedKey) ?? options.find((o) => o.event) ?? options[0]
  const selectedEvent = selected?.event
  const points = selected?.saved?.points ?? (selectedEvent && eventPoints[selectedEvent.id]) ?? null
  const feet = points ? Math.round(calculateDistanceFeet(points)) : 0

  useEffect(() => {
    if (!selectedEvent || eventPoints[selectedEvent.id]) return
    const { id, url } = selectedEvent
    let cancelled = false
    fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(`Unable to load that course (${response.status}).`)
        return response.text()
      })
      .then((gpx) => {
        if (!cancelled) setEventPoints((prev) => ({ ...prev, [id]: parseGPX(gpx) }))
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(message(err))
      })
    return () => {
      cancelled = true
    }
  }, [selectedEvent, eventPoints])

  const updateSaved = (courses: SavedCourse[]) => {
    setSaved(courses)
    storeCourses(courses)
  }

  const save = (course: SavedCourse) => {
    const exists = saved.some(({ id }) => id === course.id)
    updateSaved(exists ? saved.map((c) => (c.id === course.id ? course : c)) : [...saved, course])
    setSelectedKey(`saved:${course.id}`)
    setError(null)
  }

  const upload = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target
    const file = input.files?.[0]
    if (!file) return
    try {
      const uploaded = parseGPX(await file.text())
      if (uploaded.length < 2) throw new Error('That file has no track in it. Export it as a GPX track and try again.')
      save({
        id: crypto.randomUUID(),
        name: titleCase(file.name.replace(/\.gpx$/i, '')) || 'Uploaded course',
        points: uploaded,
      })
    } catch (err) {
      setError(message(err))
    } finally {
      input.value = '' // So the same file can be picked again.
    }
  }

  const switchTo = (next: Mode) => {
    setMode(next)
    setSwitched(true)
  }

  const draw = () => switchTo({ name: 'draw', draft: loadDraft() ?? { name: '', points: [], closed: false } })

  const edit = async () => {
    if (!selected || !points) return
    if (hasDraft && !(await confirm('You have an unfinished drawing. Discard it?', 'Discard', 'Keep it'))) return
    switchTo({
      name: 'draw',
      draft: {
        ...openLoop(points),
        name: selected.name,
        savedId: selected.saved?.id,
        eventId: selected.event?.id ?? selected.saved?.eventId,
      },
    })
  }

  const closeDrawing = () => {
    storeDraft(null)
    setHasDraft(false)
    switchTo(VIEW)
  }

  const finishDrawing = (draft: CourseDraft) => {
    save({
      id: draft.savedId ?? crypto.randomUUID(),
      name: draft.name.trim() || 'New course',
      points: closeLoop(draft),
      eventId: draft.eventId,
    })
    closeDrawing()
  }

  const remove = async (course: SavedCourse) => {
    if (!(await confirm(`Delete “${course.name}” from this browser?`, 'Delete', 'Keep it'))) return
    updateSaved(saved.filter(({ id }) => id !== course.id))
    setSelectedKey('')
  }

  if (mode.name === 'draw') {
    return (
      <main className={s.mapmaker} data-ink="orange">
        <DrawMode
          initial={mode.draft}
          start={points?.length ? courseCamera(points, 1, 1, 1).center : null}
          colors={colors}
          onDone={finishDrawing}
          onCancel={closeDrawing}
        />
      </main>
    )
  }

  if (mode.name === 'video' && selected && points) {
    return (
      <main className={s.mapmaker} data-ink="orange">
        <VideoMode
          name={selected.name}
          points={points}
          colors={colors}
          onColorsChange={setColors}
          onDraw={draw}
          onClose={() => switchTo(VIEW)}
        />
      </main>
    )
  }

  const ready = Boolean(selected && points)

  return (
    <main className={s.mapmaker} data-ink="orange">
      <div className={s.stage}>
        <CourseMap points={points} colors={colors} />
        {selected && (
          <Fit
            key={selected.key}
            as="p"
            className={`${s.name} ${measure(selected.name).em > WIDE ? s.longName : ''}`}
            wide={lineWidth(selected.name, WIDE)}
            narrow={lineWidth(selected.name, NARROW)}
            print
          >
            {selected.name}
          </Fit>
        )}
      </div>

      <Panel
        title="Mapmaker"
        tabs={{ current: 'courses', draw, video: ready ? () => switchTo({ name: 'video' }) : undefined }}
        focusOnMount={switched}
      >
        {error && <p className={s.error} role="alert">{error}</p>}
        {hasDraft && <button type="button" className={`${s.primary} ${s.resume}`} onClick={draw}>Resume drawing</button>}

        <Readout value={feet || null} unit="ft">
          <Tape length={feet} colors={colors} />
        </Readout>

        <CourseIndex
          items={index}
          selectedKey={selected?.key}
          onSelect={(key) => {
            setSelectedKey(key)
            setError(null)
          }}
        />

        <div className={`${s.cells} ${selected?.saved ? s.pairs : ''}`}>
          <button type="button" className={s.button} disabled={!ready} onClick={edit}>Edit</button>
          {selected?.saved && (
            <button type="button" className={s.button} onClick={() => remove(selected.saved!)}>Delete</button>
          )}
          <button
            type="button"
            className={s.button}
            disabled={!ready}
            onClick={() => selected && points && downloadGPX(selected.name, points)}
          >
            Download GPX
          </button>
          <label className={s.button}>
            Upload GPX
            <input
              type="file"
              accept=".gpx,application/gpx+xml,text/xml,application/xml"
              className={s.srOnly}
              onChange={upload}
            />
          </label>
        </div>

        <ColorFields colors={colors} onChange={setColors} />

        {selected && points && (
          <AddToEvent
            key={selected.key}
            name={selected.name}
            points={points}
            eventId={selected.event?.id ?? selected.saved?.eventId}
          />
        )}
      </Panel>
      {dialog}
    </main>
  )
}
