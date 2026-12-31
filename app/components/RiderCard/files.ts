import { LOOP_SECONDS } from './loop'
import type { Shape } from './shapes'

// Turns the card into a file. Everything happens in the browser, and nothing is uploaded.

export type FileKind = 'picture' | 'gif' | 'video'

/** Has a message that's safe to show. */
export class CardFileError extends Error {}

/** Draws the loop at a time in seconds, at a size in pixels, and returns the canvas it's on. */
export type DrawLoop = (seconds: number, width: number, height: number) => HTMLCanvasElement

type Options = {
  shape: Shape
  draw: DrawLoop
  signal: AbortSignal
  /** From 0 to 1. */
  onProgress: (progress: number) => void
}

const VIDEO_FPS = 30
const VIDEO_BITRATE = 14_000_000
// GIFs count in hundredths of a second. They're half size, or they'd be too big to send to anyone.
const GIF_DELAY = 8
const GIF_WIDTH = 480

function makeSheet(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true })
  if (!ctx) throw new CardFileError('This browser couldn’t make the file.')
  return {
    canvas,
    ctx,
    // Safari limits total canvas memory.
    release: () => {
      canvas.width = canvas.height = 0
    },
  }
}

export async function makePicture(source: HTMLCanvasElement): Promise<Blob> {
  // WebGL canvases are only readable until the browser shows them, so take a copy first.
  const { canvas, ctx, release } = makeSheet(source.width, source.height)
  ctx.drawImage(source, 0, 0)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  release()
  if (!blob) throw new CardFileError('This browser couldn’t make the picture.')
  return blob
}

export async function makeVideo({ shape: { width, height }, draw, signal, onProgress }: Options): Promise<Blob> {
  const { BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality, canEncodeVideo } = await import('mediabunny')
  const quality = new Quality({ bitrate: VIDEO_BITRATE })
  // Instagram wants H.264.
  if (typeof VideoEncoder === 'undefined' || !(await canEncodeVideo('avc', { width, height, quality }))) {
    throw new CardFileError('This browser can’t make videos. Try the latest Chrome, Edge or Safari.')
  }

  const { canvas, ctx, release } = makeSheet(width, height)
  const target = new BufferTarget()
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target })
  const source = new CanvasSource(canvas, { codec: 'avc', quality })
  output.addVideoTrack(source, { frameRate: VIDEO_FPS })
  try {
    await output.start()
    const frames = LOOP_SECONDS * VIDEO_FPS
    for (let i = 0; i < frames; i++) {
      signal.throwIfAborted()
      ctx.drawImage(draw(i / VIDEO_FPS, width, height), 0, 0)
      await source.add(i / VIDEO_FPS, 1 / VIDEO_FPS)
      onProgress((i + 1) / frames)
    }
    await output.finalize()
  } catch (error) {
    await output.cancel().catch(() => {})
    throw error
  } finally {
    release()
  }
  if (!target.buffer) throw new CardFileError('The video came out empty. Try again.')
  return new Blob([target.buffer], { type: 'video/mp4' })
}

export async function makeGif({ shape, draw, signal, onProgress }: Options): Promise<Blob> {
  const { GIFEncoder, applyPalette, quantize } = await import('gifenc')
  const width = GIF_WIDTH
  const height = Math.round((GIF_WIDTH * shape.height) / shape.width)
  const { ctx, release } = makeSheet(width, height)
  ctx.imageSmoothingQuality = 'high'
  const gif = GIFEncoder()
  try {
    const frames = Math.round((LOOP_SECONDS * 100) / GIF_DELAY)
    const shown = new Uint32Array(width * height)
    for (let i = 0; i < frames; i++) {
      signal.throwIfAborted()
      // Drawn at twice the size and shrunk, which smooths the engraving.
      ctx.drawImage(draw((i * GIF_DELAY) / 100, width * 2, height * 2), 0, 0, width, height)
      const pixels = ctx.getImageData(0, 0, width, height).data
      // Any finer and one frame takes more than a second, and looks the same.
      const palette = quantize(pixels, 255, { format: 'rgb444' })
      const index = applyPalette(pixels, palette)
      const clear = palette.length
      // Spots that haven't changed are left out, which makes a much smaller file.
      const colors = new Uint32Array(pixels.buffer)
      for (let j = 0; j < colors.length; j++) {
        if (i > 0 && isClose(colors[j], shown[j])) index[j] = clear
        else shown[j] = colors[j]
      }
      gif.writeFrame(index, width, height, {
        palette: [...palette, [0, 0, 0]],
        delay: GIF_DELAY * 10,
        transparent: i > 0,
        transparentIndex: clear,
        dispose: 1, // Leave the last frame under this one.
      })
      onProgress((i + 1) / frames)
      // Lets the page breathe, and Cancel work.
      await new Promise((resolve) => setTimeout(resolve))
    }
  } finally {
    release()
  }
  gif.finish()
  return new Blob([gif.bytes() as Uint8Array<ArrayBuffer>], { type: 'image/gif' })
}

/** Whether two pixels look the same. Each is four bytes in one number. */
function isClose(a: number, b: number): boolean {
  if (a === b) return true
  for (let shift = 0; shift < 24; shift += 8) {
    if (Math.abs(((a >> shift) & 255) - ((b >> shift) & 255)) > 5) return false
  }
  return true
}
