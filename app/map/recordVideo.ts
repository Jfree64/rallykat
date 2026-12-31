import type { Map as MapboxMap } from 'mapbox-gl'
import { showCourse } from '../components/CourseMap/course'
import type { TrackPoint } from '../utils/gpxParser'
import type { Footage } from './film'

// Records a turning map as an MP4, and anything that's drawn over it. It draws each frame when the map
// is ready for it, so the video is smooth however slow the computer is.

const FPS = 30
const BITRATE = 12_000_000
// How long to wait for map tiles before recording a frame without them.
const FIRST_FRAME_MS = 15_000
const FRAME_MS = 4_000

/** Has a message that's safe to show. */
export class VideoError extends Error {}

/** Resolves when the map has nothing left to load or draw. */
function settle(map: MapboxMap, timeoutMs: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout>
    // Browsers stop drawing in background tabs, so the clock only runs while this one is visible.
    const startClock = () => {
      clearTimeout(timer)
      if (!document.hidden) timer = setTimeout(done, timeoutMs)
    }
    const stop = () => {
      clearTimeout(timer)
      map.off('idle', done)
      signal.removeEventListener('abort', abort)
      document.removeEventListener('visibilitychange', startClock)
    }
    const done = () => {
      stop()
      resolve()
    }
    const abort = () => {
      stop()
      reject(signal.reason)
    }
    if (signal.aborted) return reject(signal.reason)
    signal.addEventListener('abort', abort)
    document.addEventListener('visibilitychange', startClock)
    map.on('idle', done)
    map.triggerRepaint()
    startClock()
  })
}

async function loadLogo(map: MapboxMap): Promise<HTMLImageElement | null> {
  const element = map.getContainer().querySelector('.mapboxgl-ctrl-logo')
  const url = element && getComputedStyle(element).backgroundImage.match(/^url\("?(.*?)"?\)$/)?.[1]
  if (!url) return null
  const image = new Image()
  image.src = url.replace(/\\(.)/g, '$1')
  try {
    await image.decode()
    return image
  } catch {
    return null
  }
}

// Mapbox requires its logo and credits on anything made from its maps.
function drawCredits(ctx: CanvasRenderingContext2D, logo: HTMLImageElement | null) {
  const { width, height } = ctx.canvas
  const margin = 24
  if (logo) ctx.drawImage(logo, margin, height - margin - 42, 161, 42)
  ctx.font = '20px system-ui, sans-serif'
  ctx.textAlign = 'right'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)'
  ctx.fillText('© Mapbox  © OpenStreetMap', width - margin, height - margin - 10)
}

/** One full turn. The last frame stops one step short of the first, so the video loops cleanly. */
export const oneTurn = (seconds: number): Footage => ({
  seconds,
  camera: (t) => ({ bearing: (360 * t) / seconds, visible: true, hasCourse: true }),
})

/** Where points are on the map as it stands, in pixels of a video this wide. */
export function projectOnto(map: MapboxMap, points: TrackPoint[], width: number): [number, number][] {
  const scale = width / map.getContainer().clientWidth
  return points.map(({ lat, lon }) => {
    const { x, y } = map.project([lon, lat])
    return [x * scale, y * scale]
  })
}

type Options = {
  /** Its canvas should be about `width` × `height` pixels, with `preserveDrawingBuffer` on. */
  map: MapboxMap
  width: number
  height: number
  footage: Footage
  /** What the footage draws on. The same size as the video. */
  overlay: HTMLCanvasElement | null
  signal: AbortSignal
  /** From 0 to 1. */
  onProgress: (progress: number) => void
}

export async function recordVideo({ map, width, height, footage, overlay, signal, onProgress }: Options): Promise<Blob> {
  const { BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality, canEncodeVideo } = await import('mediabunny')

  const quality = new Quality({ bitrate: BITRATE })
  // Instagram wants H.264.
  if (typeof VideoEncoder === 'undefined' || !(await canEncodeVideo('avc', { width, height, quality }))) {
    throw new VideoError('This browser can’t make videos. Try the latest Chrome, Edge or Safari.')
  }

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw new VideoError('This browser couldn’t start the video.')

  const target = new BufferTarget()
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target })
  const source = new CanvasSource(canvas, { codec: 'avc', quality })
  output.addVideoTrack(source, { frameRate: FPS })

  try {
    const logo = await loadLogo(map)
    await output.start()

    const frames = Math.round(footage.seconds * FPS)
    const over = footage.draw && overlay?.getContext('2d')
    let timeout = FIRST_FRAME_MS
    for (let i = 0; i < frames; i++) {
      const time = i / FPS
      const { bearing, visible, hasCourse } = footage.camera(time)
      map.setBearing(bearing)
      showCourse(map, hasCourse)
      if (visible) {
        await settle(map, timeout, signal)
        timeout = FRAME_MS
        ctx.drawImage(map.getCanvas(), 0, 0, width, height)
        drawCredits(ctx, logo)
      }
      signal.throwIfAborted()
      if (over) {
        footage.draw?.(over, time, (points) => projectOnto(map, points, width))
        ctx.drawImage(over.canvas, 0, 0)
      }
      await source.add(time, 1 / FPS)
      onProgress((i + 1) / frames)
    }
    await output.finalize()
  } catch (error) {
    await output.cancel().catch(() => {})
    throw error
  } finally {
    // Safari limits total canvas memory.
    canvas.width = canvas.height = 0
  }

  if (!target.buffer) throw new VideoError('The video came out empty. Try again.')
  return new Blob([target.buffer], { type: 'video/mp4' })
}
