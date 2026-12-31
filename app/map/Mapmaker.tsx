'use client'

import dynamic from 'next/dynamic'
import { useEffect, useMemo, useState, type ChangeEvent } from 'react'
import Fit from '../components/acid/Fit'
import { measure } from '../components/acid/fitText'
import CourseMap from '../components/CourseMap'
import { DEFAULT_COLORS, courseCamera } from '../components/CourseMap/course'
import type { SanityCourse, SanityEventMapItem } from '../lib/sanity'
import { flattenCourse } from '../utils/courseShape'
import { buildGPX, calculateDistanceFeet, courseFileName, parseGPX, type TrackPoint } from '../utils/gpxParser'
import AddToEvent from './AddToEvent'
import ColorFields from './ColorFields'
import CourseIndex, { type IndexItem } from './CourseIndex'
import type { MapData } from './data'
import type { CourseStats } from './film/label'
import Panel from './Panel'
import Readout from './Readout'
import SaveCourse from './SaveCourse'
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

/** One of three kinds: kept in this browser, shared by every race, or an older race's own. */
interface CourseOption {
  /** Unique across all three. */
  key: string
  group: string
  name: string
  /** Where its GPX file is, unless it's kept in this browser. */
  url?: string
  saved?: SavedCourse
  course?: SanityCourse
  race?: SanityEventMapItem
}

const SAVED_GROUP = 'Your courses'
const SECRET_GROUP = 'Secret'
const SHARED_GROUP = 'Courses'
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

export default function Mapmaker({ courses, races, shapes, inks, events, failed }: MapData) {
  const [mode, setMode] = useState<Mode>(VIEW)
  // Not on the first load, when the focus belongs at the top of the page.
  const [switched, setSwitched] = useState(false)
  const [colors, setColors] = useState(DEFAULT_COLORS)
  const [saved, setSaved] = useState<SavedCourse[]>([])
  const [selectedKey, setSelectedKey] = useState('')
  // By address. A changed course gets a new one.
  const [files, setFiles] = useState<Record<string, TrackPoint[]>>({})
  const [error, setError] = useState<string | null>(
    failed ? 'Unable to load the courses. Refresh the page to try again.' : null,
  )
  /** A course that was just saved, and the older race it came from. */
  const [justSaved, setJustSaved] = useState<{ message: string; eventId?: string } | null>(null)
  const [hasDraft, setHasDraft] = useState(false)
  const [confirm, dialog] = useConfirm()

  useEffect(() => {
    setSaved(loadCourses())
    setHasDraft(Boolean(loadDraft()))
  }, [])

  const options = useMemo<CourseOption[]>(() => {
    const byName = (a: CourseOption, b: CourseOption) => a.name.localeCompare(b.name)
    const mine = saved.map((course) => ({ key: `saved:${course.id}`, group: SAVED_GROUP, name: course.name, saved: course }))
    const shared = courses.map((course) => ({
      key: `course:${course.id}`,
      group: course.isSecret ? SECRET_GROUP : SHARED_GROUP,
      name: course.name || 'Untitled',
      url: course.url,
      course,
    }))
    const older = races.map((race) => ({
      key: `event:${race.id}`,
      group: race.seriesName ? titleCase(race.seriesName) : 'Other',
      name: race.eventName || 'Untitled',
      url: race.url,
      race,
    }))
    return [
      ...mine.sort(byName),
      ...shared.sort((a, b) => Number(b.course.isSecret) - Number(a.course.isSecret) || byName(a, b)),
      ...older.sort((a, b) => a.group.localeCompare(b.group) || byName(a, b)),
    ]
  }, [saved, courses, races])

  const index = useMemo<IndexItem[]>(
    () =>
      options.map(({ key, group, name, saved: mine, url }) => ({
        key,
        group,
        name,
        shape: mine ? flattenCourse(mine.points) : ((url ? shapes[url] : null) ?? null),
      })),
    [options, shapes],
  )
  // Start on one that's been raced. A course that was just saved takes a moment to come back from the
  // server, and nothing is selected until then: standing in another could add the wrong one to an event.
  const selected = selectedKey
    ? options.find((o) => o.key === selectedKey)
    : (options.find((o) => o.race || o.group === SHARED_GROUP) ?? options[0])
  const url = selected?.url
  const points = selected?.saved?.points ?? (url ? files[url] : null) ?? null
  const feet = points ? Math.round(calculateDistanceFeet(points)) : 0

  // What's known about it comes from the shared course, or the older race, that it is or started from.
  const original = courses.find(({ id }) => id === selected?.saved?.courseId)
  const details = selected?.course ?? original ?? selected?.race ?? races.find(({ id }) => id === selected?.saved?.eventId)
  const raceId = details && ('raceId' in details ? details.raceId : details.id)
  const stats = useMemo<CourseStats>(
    () => ({
      length: feet,
      difficulty: details?.difficulty,
      type: details?.courseType,
      feature: details?.feature,
    }),
    [feet, details],
  )

  useEffect(() => {
    if (!url || files[url]) return
    let cancelled = false
    fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(`Unable to load that course (${response.status}).`)
        return response.text()
      })
      .then((gpx) => {
        if (!cancelled) setFiles((prev) => ({ ...prev, [url]: parseGPX(gpx) }))
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(message(err))
      })
    return () => {
      cancelled = true
    }
  }, [url, files])

  const updateSaved = (courses: SavedCourse[]) => {
    setSaved(courses)
    storeCourses(courses)
  }

  const select = (key: string) => {
    setSelectedKey(key)
    setError(null)
    setJustSaved(null)
  }

  const save = (course: SavedCourse) => {
    const exists = saved.some(({ id }) => id === course.id)
    updateSaved(exists ? saved.map((c) => (c.id === course.id ? course : c)) : [...saved, course])
    select(`saved:${course.id}`)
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
        eventId: selected.race?.id ?? selected.saved?.eventId,
        courseId: selected.course?.id ?? selected.saved?.courseId,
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
      courseId: draft.courseId,
    })
    closeDrawing()
  }

  // It's everyone's now, so the copy in this browser can go.
  const finishSaving = (courseId: string, text: string) => {
    if (selected?.saved) updateSaved(saved.filter(({ id }) => id !== selected.saved!.id))
    select(`course:${courseId}`)
    setJustSaved({ message: text, eventId: selected?.race?.id ?? selected?.saved?.eventId })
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
          stats={stats}
          ink={raceId ? inks[raceId] : undefined}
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
          onSelect={select}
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

        {selected?.course && (
          <p className={s.hint}>
            {selected.course.races.length ? `In ${selected.course.races.join(', ')}.` : 'No race uses it yet.'}
          </p>
        )}
        {justSaved && <p className={s.success} role="status">{justSaved.message}</p>}
        {events === null && (
          <p className={s.error}>SANITY_API_WRITE_TOKEN isn’t set on the server, so courses can’t be saved or added to events.</p>
        )}
        {events && selected?.course && (
          <AddToEvent
            key={selected.key}
            courseId={selected.course.id}
            events={events}
            eventId={justSaved?.eventId}
          />
        )}
        {events && selected && !selected.course && points && (
          <SaveCourse
            key={selected.key}
            name={selected.name}
            points={points}
            original={original}
            details={details}
            onSaved={finishSaving}
          />
        )}
      </Panel>
      {dialog}
    </main>
  )
}
