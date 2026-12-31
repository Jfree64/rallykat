import { DIFFICULTIES } from '../../../cms/utils/courseOptions'
import { easeOut, progress, steps } from './motion'
import { setRow, type Fonts } from './type'

// The course's stats, laid out like the box on its race's page (app/events/[event]/CourseLabel.tsx).

export interface CourseStats {
  /** In feet. */
  length: number
  difficulty?: string | null
  type?: string | null
  feature?: string | null
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

const BORDER = 5
const PAD = 22
/** The rest is for the rows. */
const MAIN_SHARE = 0.4
const COUNT_SECONDS = 0.9
const METER_WIDTH = 150

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

const rowsOf = ({ difficulty, type, feature }: CourseStats) =>
  [
    ['Difficulty', difficulty && capitalize(difficulty)],
    ['Type', type && capitalize(type)],
    ['Feature', feature && capitalize(feature)],
  ].filter((row): row is [string, string] => Boolean(row[1]))

export const countRows = (stats: CourseStats) => rowsOf(stats).length

type Colors = { ink: string; on: string }

/** Draws the box `t` seconds after it starts to appear, with `gone` of it wiped away again. */
export type DrawLabel = (ctx: CanvasRenderingContext2D, t: number, gone: number) => void

export function createLabel(stats: CourseStats, box: Box, { ink, on }: Colors, fonts: Fonts): DrawLabel {
  const rows = rowsOf(stats)
  const mainWidth = rows.length ? Math.round(box.width * MAIN_SHARE) : box.width
  const rowHeight = box.height / Math.max(rows.length, 1)
  const labelSize = 28
  const unitSize = 46

  const labelFont = `600 condensed ${labelSize}px ${fonts.text}`
  const valueFont = (size: number) => `850 expanded ${size}px ${fonts.text}`
  const setFigure = (value: number, fontSize?: number) =>
    setRow(value.toLocaleString('en-US'), {
      family: fonts.display,
      width: mainWidth - PAD * 2,
      maxHeight: box.height - PAD * 2 - labelSize - unitSize - 30,
      color: on,
      fontSize,
    })
  const total = setFigure(stats.length)

  /** Shrinks long values, and breaks them over two lines when that keeps them much bigger. */
  const fitValue = (ctx: CanvasRenderingContext2D, text: string, width: number): { lines: string[]; size: number } => {
    const largest = Math.min(rowHeight * 0.45, 50)
    ctx.font = valueFont(largest)
    const words = text.split(' ')
    const options = [[text], ...words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')])]
    return options
      .map((lines) => {
        const widest = Math.max(...lines.map((line) => ctx.measureText(line).width))
        return { lines, size: Math.min(largest, (largest * width) / widest, (rowHeight * 0.8) / lines.length) }
      })
      .reduce((best, option) => (option.size > best.size * (best.lines.length > 1 ? 1 : 1.35) ? option : best))
  }

  const drawMain = (ctx: CanvasRenderingContext2D, t: number) => {
    ctx.fillStyle = ink
    ctx.fillRect(box.x, box.y, mainWidth, box.height)
    ctx.fillStyle = on
    ctx.textBaseline = 'top'
    ctx.font = labelFont
    ctx.fillText('LENGTH', box.x + PAD, box.y + PAD)
    ctx.textBaseline = 'alphabetic'
    ctx.font = valueFont(unitSize)
    const bottom = box.y + box.height - PAD - 6
    ctx.fillText('feet', box.x + PAD - 2, bottom)
    const count = Math.round(stats.length * easeOut(progress(t, 0.1, COUNT_SECONDS)))
    const number = count === stats.length ? total : setFigure(count, total.fontSize)
    ctx.drawImage(number.image, box.x + PAD, bottom - unitSize - 6 - number.height)
  }

  const drawRowAt = (ctx: CanvasRenderingContext2D, i: number) => {
    const [label, value] = rows[i]
    const x = box.x + mainWidth
    const middle = box.y + rowHeight * (i + 0.5)
    const width = box.width - mainWidth
    ctx.fillStyle = '#000'
    ctx.fillRect(x, box.y + rowHeight * i, width, rowHeight)
    ctx.fillStyle = ink
    if (i > 0) ctx.fillRect(x, box.y + rowHeight * i - BORDER / 2, width, BORDER)
    ctx.textBaseline = 'middle'
    ctx.font = labelFont
    ctx.fillText(label.toUpperCase(), x + PAD, middle + 2)

    const start = x + PAD + ctx.measureText('DIFFICULTY').width + PAD
    const meter = label === 'Difficulty' ? METER_WIDTH : 0
    const { lines, size } = fitValue(ctx, value, box.x + box.width - PAD - start - meter)
    ctx.font = valueFont(size)
    lines.forEach((line, n) => ctx.fillText(line, start, middle + 2 + (n - (lines.length - 1) / 2) * size * 1.02))
    if (!meter) return

    const level = DIFFICULTIES.findIndex((option) => option.title === value) + 1
    const left = start + ctx.measureText(value).width + 22
    ctx.strokeStyle = ink
    ctx.lineWidth = 4
    for (let n = 0; level > 0 && n < DIFFICULTIES.length; n++) {
      const square: [number, number, number, number] = [left + n * 34, middle - 12, 24, 24]
      if (n < level) ctx.fillRect(...square)
      ctx.strokeRect(...square)
    }
  }

  return (ctx, t, gone) => {
    if (t <= 0 || gone >= 1) return
    // Each part is printed from the left, and leaves the same way.
    const print = (part: number, x: number, y: number, width: number, height: number, draw: () => void) => {
      const from = steps(progress(gone, part * 0.1, 0.6))
      const to = steps(progress(t, part * 0.11, 0.3))
      if (to <= from) return
      ctx.save()
      ctx.beginPath()
      ctx.rect(x + width * from, y, width * (to - from), height)
      ctx.clip()
      draw()
      ctx.restore()
    }
    ctx.save()
    ctx.textAlign = 'left'
    print(0, box.x, box.y, mainWidth, box.height, () => drawMain(ctx, t))
    rows.forEach((_, i) => {
      print(i + 1, box.x + mainWidth, box.y + rowHeight * i - BORDER, box.width - mainWidth, rowHeight + BORDER * 2, () => {
        drawRowAt(ctx, i)
        ctx.strokeStyle = ink
        ctx.lineWidth = BORDER
        ctx.strokeRect(box.x + BORDER / 2, box.y + BORDER / 2, box.width - BORDER, box.height - BORDER)
      })
    })
    ctx.restore()
  }
}
