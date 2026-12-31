'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { useStill } from '../components/acid/motion'
import {
  COURSE_STYLE,
  DEFAULT_COLORS,
  DEFAULT_PITCH,
  MAPBOX_TOKEN,
  courseCamera,
  drawCourse,
  parseColor,
  type CourseColors,
} from '../components/CourseMap/course'
import { useTurn } from '../components/CourseMap/useTurn'
import type { Ink } from '../lib/seriesInk'
import { courseFileName, type TrackPoint } from '../utils/gpxParser'
import ColorFields from './ColorFields'
import { createFilm, FILM_EXTRA_SECONDS, type Direction } from './film'
import type { CourseStats } from './film/label'
import { loadFonts, type Fonts } from './film/type'
import { useFilm } from './film/useFilm'
import Mark from './Mark'
import Panel from './Panel'
import Readout from './Readout'
import { VideoError, oneTurn, recordVideo } from './recordVideo'
import Segments from './Segments'
import Tape from './Tape'
import s from './page.module.css'

// Instagram's sizes.
const SHAPES = [
  { value: 'reel', label: 'Reel', width: 1080, height: 1920 },
  { value: 'post', label: 'Post', width: 1080, height: 1350 },
  { value: 'square', label: 'Square', width: 1080, height: 1080 },
]
const SHAPE_OPTIONS = SHAPES.map(({ value, label, width, height }) => ({
  value,
  label,
  icon: (
    <svg viewBox="-75 -75 1230 2070" aria-hidden="true" focusable="false">
      <rect x="0" y={1920 - height} width={width} height={height} />
    </svg>
  ),
}))
const LENGTHS = [10, 15, 30].map((seconds) => ({ value: String(seconds), label: `${seconds}s` }))
const KINDS = [
  { value: 'full', label: 'Full video' },
  { value: 'map', label: 'Just the map' },
]
const DIRECTIONS: { value: Direction; label: string }[] = [
  { value: 'forwards', label: 'Forwards' },
  { value: 'reverse', label: 'Reverse' },
]
// How much of the frame's width the course fills at zoom 0.
const FILL = 0.55
const LINE_WIDTH = 0.011

/** An ink and its partner from globals.css. */
function inkColors(ink: Ink): CourseColors {
  const probe = document.createElement('div')
  probe.dataset.ink = ink
  document.body.append(probe)
  const style = getComputedStyle(probe)
  const [start, end] = ['--ink', '--ink-2'].map((name) => parseColor(style.getPropertyValue(name).trim()))
  probe.remove()
  return { start: start ?? DEFAULT_COLORS.start, end: end ?? DEFAULT_COLORS.end }
}

type Props = {
  name: string
  points: TrackPoint[]
  stats: CourseStats
  /** Its series' ink. The full video is printed in it unless other colors were picked. */
  ink?: Ink
  colors: CourseColors
  onColorsChange: (colors: CourseColors) => void
  onDraw: () => void
  onClose: () => void
}

/** Previews a course in Instagram's shapes and records it: the full video, or one turn of the map. */
export default function VideoMode({ name, points, stats, ink = 'orange', colors, onColorsChange, onDraw, onClose }: Props) {
  const [kind, setKind] = useState(KINDS[0].value)
  const [direction, setDirection] = useState<Direction>('forwards')
  const [filmColors, setFilmColors] = useState(() => (colors === DEFAULT_COLORS ? inkColors(ink) : colors))
  const [fonts, setFonts] = useState<Fonts | null>(null)
  const [shapeName, setShapeName] = useState(SHAPES[0].value)
  const [length, setLength] = useState('15')
  const [zoom, setZoom] = useState(0)
  const [pitch, setPitch] = useState(DEFAULT_PITCH)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [video, setVideo] = useState<{ file: File; url: string } | null>(null)

  const shape = SHAPES.find(({ value }) => value === shapeName) ?? SHAPES[0]
  const seconds = Number(length)
  const recording = progress !== null
  const isFull = kind === 'full'
  const lineColors = isFull ? filmColors : colors

  const stageRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const overlayRef = useRef<HTMLCanvasElement>(null)
  const recordingRef = useRef<AbortController | null>(null)
  const [map, setMap] = useState<mapboxgl.Map | null>(null)
  const [stage, setStage] = useState({ width: 0, height: 0, pixelRatio: 1 })

  // The map is laid out so its canvas has exactly the video's pixels, then scaled down to fit.
  const width = shape.width / stage.pixelRatio
  const height = shape.height / stage.pixelRatio
  const scale = Math.min(stage.width / width, stage.height / height)

  useEffect(() => {
    const element = stageRef.current
    if (!element) return
    const measure = () =>
      setStage({ width: element.clientWidth, height: element.clientHeight, pixelRatio: window.devicePixelRatio || 1 })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!containerRef.current || !MAPBOX_TOKEN) return
    mapboxgl.accessToken = MAPBOX_TOKEN
    const instance = new mapboxgl.Map({
      container: containerRef.current,
      style: COURSE_STYLE,
      ...courseCamera(points, containerRef.current.clientWidth, containerRef.current.clientHeight, FILL),
      interactive: false,
      antialias: true,
      preserveDrawingBuffer: true,
      fadeDuration: 0,
    })
    instance.on('load', () => setMap(instance))
    return () => {
      recordingRef.current?.abort()
      setMap(null)
      instance.remove()
    }
  }, [points])

  useEffect(() => {
    if (map) drawCourse(map, points, lineColors, width * LINE_WIDTH)
  }, [map, points, lineColors, width])

  useEffect(() => {
    if (!map) return
    map.resize()
    const camera = courseCamera(points, width, height, FILL)
    map.jumpTo({ center: camera.center, zoom: camera.zoom + zoom, pitch })
  }, [map, points, width, height, zoom, pitch])

  useEffect(() => {
    let cancelled = false
    loadFonts().then((loaded) => {
      if (!cancelled) setFonts(loaded)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const film = useMemo(
    () =>
      isFull && fonts
        ? createFilm({
            name,
            direction,
            points,
            stats,
            colors: filmColors,
            fonts,
            width: shape.width,
            height: shape.height,
            turnSeconds: seconds,
            lineWidth: shape.width * LINE_WIDTH,
          })
        : null,
    [isFull, fonts, name, direction, points, stats, filmColors, shape, seconds],
  )
  const busy = recording || Boolean(video)
  const still = useStill()
  const goTo = useFilm(map, film, overlayRef, busy)
  // So the sliders show what they change.
  const showMap = () => {
    if (film) goTo(film.mapAt, (now) => now >= film.mapAt && film.camera(now).visible)
  }

  useTurn(map, 360 / (seconds * 1000), isFull || busy)

  useEffect(() => () => {
    if (video) URL.revokeObjectURL(video.url)
  }, [video])

  const record = async () => {
    if (!map || (isFull && !film)) return
    const footage = film ?? oneTurn(seconds)
    const controller = new AbortController()
    recordingRef.current = controller
    setError(null)
    setProgress(0)
    try {
      const blob = await recordVideo({
        map,
        width: shape.width,
        height: shape.height,
        footage,
        overlay: overlayRef.current,
        signal: controller.signal,
        onProgress: setProgress,
      })
      const title = isFull ? `${name} ${direction}` : name
      const file = new File([blob], `${courseFileName(title)}-${shape.value}.mp4`, { type: blob.type })
      setVideo({ file, url: URL.createObjectURL(file) })
    } catch (err) {
      if (controller.signal.aborted) return
      console.error('Error recording the video:', err)
      setError(err instanceof VideoError ? err.message : 'Unable to make the video. Try again.')
    } finally {
      setProgress(null)
    }
  }

  const totalSeconds = isFull ? seconds + FILM_EXTRA_SECONDS : seconds
  const canShare = Boolean(video && navigator.canShare?.({ files: [video.file] }))
  const share = () => {
    if (!video) return
    // Rejects when someone closes the share sheet.
    navigator.share({ files: [video.file] }).catch(() => {})
  }

  const footer = video ? (
    <>
      <a className={s.primary} href={video.url} download={video.file.name}>Download</a>
      <div className={s.cells}>
        {canShare && <button type="button" className={s.button} onClick={share}>Share</button>}
        <button type="button" className={s.button} onClick={() => setVideo(null)}>Change it</button>
        <button type="button" className={s.button} onClick={onClose}>Done</button>
      </div>
    </>
  ) : recording ? (
    <button type="button" className={s.button} onClick={() => recordingRef.current?.abort()}>Cancel</button>
  ) : (
    <button type="button" className={s.primary} disabled={!map || (isFull && !film)} onClick={record}>Record</button>
  )

  return (
    <>
      <div className={`${s.stage} ${s.videoStage}`}>
        <div ref={stageRef} className={s.videoFit}>
          <div className={s.frame} style={{ width: width * scale, height: height * scale }}>
            <span className={s.widthMark} aria-hidden="true"><span>{shape.width}</span></span>
            <span className={s.heightMark} aria-hidden="true"><span>{shape.height}</span></span>
            <div className={s.screen}>
              <div ref={containerRef} style={{ width, height, transform: `scale(${scale})`, transformOrigin: '0 0' }} />
              {isFull && (
                <canvas
                  ref={overlayRef}
                  className={s.overlay}
                  width={shape.width}
                  height={shape.height}
                  role="img"
                  aria-label={`Preview of the video for ${name}, ${direction}`}
                />
              )}
              {video && <video className={s.result} src={video.url} autoPlay loop muted playsInline controls />}
            </div>
          </div>
        </div>
      </div>

      {/* Leaving would throw away a recording, so there's only Cancel until it's done. */}
      <Panel
        title={video ? 'Video ready' : 'Make a video'}
        tabs={{ current: 'video', courses: recording ? undefined : onClose, draw: recording ? undefined : onDraw }}
        focusOnMount
        footer={footer}
      >
        {error && <p className={s.error} role="alert">{error}</p>}
        {video ? (
          <Readout value={totalSeconds} unit="s">
            <Tape length={totalSeconds} step={0.5} colors={lineColors} />
          </Readout>
        ) : recording ? (
          <>
            <Readout value={Math.floor(progress * 100)} unit="%">
              <Tape length={totalSeconds} step={0.5} colors={lineColors} done={progress} />
            </Readout>
            <label className={s.srOnly} htmlFor="video-progress">Recording</label>
            <progress id="video-progress" className={s.srOnly} value={progress} />
            <p className={s.hint}><b>Recording.</b> Keep this tab open. It pauses in the background.</p>
          </>
        ) : (
          <>
            <Segments name="video-kind" label="Export" options={KINDS} value={kind} onChange={setKind} />
            {isFull && (
              <Segments
                name="video-direction"
                label="Direction"
                options={DIRECTIONS}
                value={direction}
                onChange={(value) => {
                  setDirection(value as Direction)
                  goTo(still && film ? film.titleAt : 0)
                }}
              />
            )}
            <Segments
              name="video-length"
              label="Length of one turn"
              options={LENGTHS}
              value={length}
              onChange={setLength}
              big
            />
            <Segments
              name="video-shape"
              label="Shape"
              options={SHAPE_OPTIONS}
              value={shapeName}
              onChange={setShapeName}
              tall
            />
            <div className={s.slider}>
              <label className={s.label} htmlFor="video-zoom">Zoom</label>
              <output htmlFor="video-zoom">{Number((2 ** zoom).toFixed(2))}×</output>
              <input
                id="video-zoom"
                type="range"
                min={-2}
                max={1}
                step={0.05}
                value={zoom}
                onChange={(e) => {
                  setZoom(e.target.valueAsNumber)
                  showMap()
                }}
              />
            </div>
            <div className={s.slider}>
              <label className={s.label} htmlFor="video-tilt">Tilt</label>
              <output htmlFor="video-tilt">{pitch}°</output>
              <input
                id="video-tilt"
                type="range"
                min={0}
                max={70}
                value={pitch}
                onChange={(e) => {
                  setPitch(e.target.valueAsNumber)
                  showMap()
                }}
              />
            </div>
            <ColorFields key={kind} colors={lineColors} onChange={isFull ? setFilmColors : onColorsChange} />
            {isFull && (
              <p className={s.hint}>{totalSeconds} seconds in all: the name, one turn from the stats to the map, then RallyKat.nyc.</p>
            )}
          </>
        )}
        <Mark points={points} />
      </Panel>
    </>
  )
}
