import { fitLines, measure } from '../../components/acid/fitText'
import type { Point } from './course'
import { clamp } from './motion'

// Nord set in rows as wide as the frame, and cut into slices like the wordmark in the footer.

export interface Fonts {
  display: string
  text: string
}

export interface Row {
  image: HTMLCanvasElement
  width: number
  /** Uncut. */
  height: number
  /** Empty space under the letters, which slices leave out. */
  pad: number
  fontSize: number
}

const TRACKING = -0.02
const REFERENCE = 200
/** Between rows. */
export const GAP = 7
/** How much shows of the first echo and the last one. */
const ECHO_SHARES = [0.92, 0.28]

export async function loadFonts(): Promise<Fonts> {
  const style = getComputedStyle(document.documentElement)
  const fonts = {
    display: style.getPropertyValue('--font-display'),
    text: style.getPropertyValue('--font-text'),
  }
  // Without them, it's set in what the page would fall back to.
  await Promise.allSettled(
    [`20px ${fonts.display}`, `600 condensed 20px ${fonts.text}`, `850 expanded 20px ${fonts.text}`].map((font) =>
      document.fonts.load(font),
    ),
  )
  return fonts
}

function setFont(ctx: CanvasRenderingContext2D, family: string, size: number) {
  ctx.font = `${size}px ${family}`
  // Safari may not have these. The line is measured after, so it still fits.
  ctx.letterSpacing = `${size * TRACKING}px`
  ctx.wordSpacing = `${size * -0.17}px`
}

/** Where the ink of a line is, for each pixel of font size. */
function measureInk(ctx: CanvasRenderingContext2D, text: string, family: string) {
  setFont(ctx, family, REFERENCE)
  const box = ctx.measureText(text)
  return {
    left: box.actualBoundingBoxLeft / REFERENCE,
    width: Math.max(box.actualBoundingBoxLeft + box.actualBoundingBoxRight, 1) / REFERENCE,
    ascent: box.actualBoundingBoxAscent / REFERENCE,
    descent: Math.max(box.actualBoundingBoxDescent, 0) / REFERENCE,
  }
}

type SetOptions = {
  family: string
  width: number
  color: string
  maxHeight?: number
  /** Instead of fitting the width. */
  fontSize?: number
  /** Sets the letters in a solid bar of this color. */
  bar?: string
}

/** Sets a line so its ink is exactly `width` wide, or less if that would make it too tall. */
export function setRow(text: string, { family, width, color, maxHeight = Infinity, fontSize, bar }: SetOptions): Row {
  const image = document.createElement('canvas')
  const ctx = image.getContext('2d')!
  const line = text.toUpperCase()
  const ink = measureInk(ctx, line, family)
  const pad = bar ? Math.round(width * 0.02) : 0
  const size = fontSize ?? Math.min((width - pad * 2) / ink.width, (maxHeight - pad * 2) / (ink.ascent + ink.descent))
  const height = (ink.ascent + ink.descent) * size + pad * 2

  image.width = Math.ceil(bar ? width : ink.width * size)
  image.height = Math.ceil(height)
  if (bar) {
    ctx.fillStyle = bar
    ctx.fillRect(0, 0, image.width, image.height)
  }
  setFont(ctx, family, size)
  ctx.fillStyle = color
  ctx.fillText(line, pad + ink.left * size, pad + ink.ascent * size)
  return { image, width: image.width, height, pad, fontSize: size }
}

/** Breaks a name into rows that together are at most `maxHeight` tall. */
export function setName(name: string, options: SetOptions & { maxHeight: number }): Row[] {
  const lines = fitLines(name, 6.5, TRACKING).map(({ text }) => text)
  const heights = lines.map((line) => (options.width / measure(line, TRACKING).em) * 0.75)
  const scale = Math.min(1, options.maxHeight / heights.reduce((a, b) => a + b, 0))
  return lines.map((line, i) => setRow(line, { ...options, maxHeight: heights[i] * scale }))
}

/**
 * How much of each echo of a row shows, from the first to the last, so that together they fill `space`
 * exactly. It takes as few as it can, but at least `min`.
 */
export function echoShares(space: number, row: Row, min = 1): number[] {
  for (let count = min; ; count++) {
    const shares = Array.from({ length: count }, (_, i) => {
      const [first, last] = ECHO_SHARES
      return first + ((last - first) * i) / Math.max(count - 1, 1)
    })
    const letters = Math.max(space - (count - 1) * GAP, 0) / row.height
    const scale = letters / shares.reduce((a, b) => a + b, 0)
    if (scale <= 1) return shares.map((share) => share * scale)
  }
}

/** The height a row takes up with this much of it showing, with the gap under it. */
export const heightOf = (row: Row, share: number) => row.height * clamp(share) + GAP

/** Draws a row with its top cut off so only `share` of it shows. Returns its height, with the gap. */
export function drawRow(ctx: CanvasRenderingContext2D, row: Row, x: number, y: number, share: number): number {
  const open = clamp(share)
  const height = row.height * open
  if (height > 0) {
    const top = Math.max(row.height - height - row.pad * (1 - open), 0)
    ctx.drawImage(row.image, 0, top, row.width, height, x, y, row.width, height)
  }
  return height + GAP
}

export type DrawMovingRow = (ctx: CanvasRenderingContext2D, row: Row, from: Point, to: Point, share: number) => void

/** Like drawRow, for a row that moves during the frame. It's smeared over the way it went. */
export function createBlur(): DrawMovingRow {
  let [front, back] = [0, 1].map(() => document.createElement('canvas').getContext('2d')!)

  return (ctx, row, from, to, share) => {
    const [moveX, moveY] = [to[0] - from[0], to[1] - from[1]]
    const [left, top] = [Math.min(from[0], to[0]), Math.min(from[1], to[1])]
    const width = Math.ceil(row.width + Math.abs(moveX))
    const height = Math.ceil(row.height * share + Math.abs(moveY))
    if (left >= ctx.canvas.width || left + width <= 0 || top >= ctx.canvas.height || top + height <= 0) return
    const distance = Math.max(Math.abs(moveX), Math.abs(moveY))
    if (distance < 1) {
      drawRow(ctx, row, to[0], to[1], share)
      return
    }
    for (const { canvas } of [front, back]) {
      if (canvas.width < width) canvas.width = width
      if (canvas.height < height) canvas.height = height
    }
    front.clearRect(0, 0, width, height)
    drawRow(front, row, from[0] - left, from[1] - top, share)
    // Averaging it with a shifted copy of itself doubles the number of copies each time, so a few
    // rounds are enough to be smooth.
    for (let part = 0.5; distance * part >= 1; part /= 2) {
      back.clearRect(0, 0, width, height)
      back.save()
      back.globalCompositeOperation = 'lighter'
      back.globalAlpha = 0.5
      back.drawImage(front.canvas, 0, 0, width, height, 0, 0, width, height)
      back.drawImage(front.canvas, 0, 0, width, height, moveX * part, moveY * part, width, height)
      back.restore()
      ;[front, back] = [back, front]
    }
    ctx.drawImage(front.canvas, 0, 0, width, height, left, top, width, height)
  }
}
