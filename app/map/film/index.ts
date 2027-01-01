import type { CourseColors } from '../../components/CourseMap/course'
import type { TrackPoint } from '../../utils/gpxParser'
import { createLine, pointAt, strokeLine, type Point } from './course'
import { countRows, createLabel, type CourseStats } from './label'
import { clamp, easeOut, mix, progress, spring, tipOver, turnFromRest } from './motion'
import { createBlur, drawRow, echoShares, GAP, heightOf, setName, setRow, type Fonts, type Row } from './type'

// The full video: the course's name, its line stacked up over graph paper with its stats, the map, and
// the site's address. The stack and the map share one turn. Every frame is drawn from nothing but its
// time, so the preview and the recording are the same.

export type Direction = 'forwards' | 'reverse'

/** What recordVideo.ts records. */
export interface Footage {
  seconds: number
  /** Which way the map faces, whether any of it shows, and whether the course is on it yet. */
  camera: (t: number) => { bearing: number; visible: boolean; hasCourse: boolean }
  /** Draws what goes over the map. `project` gives a course's place on the map, in the video's pixels. */
  draw?: (ctx: CanvasRenderingContext2D, t: number, project: Project) => void
}

/** Null while there's no map yet. */
export type Project = (points: TrackPoint[]) => Point[] | null

export interface Film extends Required<Footage> {
  /** When the map is all there. */
  mapAt: number
  /** When the whole name can be read. */
  titleAt: number
  /** When all the stats can. */
  statsAt: number
}

/** What the film adds to one turn. The turn starts when the course tips over, and ends under the bump. */
export const FILM_EXTRA_SECONDS = 4.7

const TITLE_SECONDS = 1.25
/** The name is alone until its echoes start to come out of it. */
const ECHO_AT = 0.1
const ECHO_SECONDS = 0.34
const LEAVE_SECONDS = 0.42
/** From the first echo to the last one, however many there are. */
const ECHO_SPREAD = 0.2
const LEAVE_SPREAD = 0.12
/** How much time the motion blur covers: a bit over half a frame. */
const SHUTTER = 0.02
// Seconds into the course.
const GRID_AT = -0.35
/** While the name is still on its way out. */
const TRACE_AT = -0.2
/** The course tips over, turns and spreads into layers, all at once, the moment the line is all there. */
const SPREAD_AT = 1.6
const LABEL_AT = 1.75
/** The layers fall together, and the stats go with them. */
const FOLD_AT = 5
/** When the top layer hits the map, and the rest are under it. */
const HIT_AT = 5.415
/** The bottom layer is in place this long before, so the stack closes where the map's line will be. */
const PILE_SECONDS = 0.1
/**
 * The graph paper starts to go a moment before, so it's already open in the first frame after they land.
 * Less than a frame, or the map would show while they're still above it.
 */
const REVEAL_AT = HIT_AT - 0.03
const REVEAL_SECONDS = 0.3
/** How long their ink takes to fade into the map's own line. */
const FADE_SECONDS = 0.4
// Seconds into the bump.
const FLOOD_SECONDS = 0.45

const COLUMNS = 12
// H.264 keeps color in 2 × 2 blocks. Lines that don't fill whole ones, starting on an even pixel, go dim.
const GRID_LINE = 2
const MARGIN = 36
/** How flat the course lies once it's tilted. */
const SQUASH = 0.5
/** How thick the top layer is, next to the line on the map. */
const STACK_LINE = 0.85
/** The dot's radius, next to the line's thickness. */
const DOT_SIZE = 1.7
const LAYER_STEP = 44
const MAX_LAYERS = 14

type Options = {
  name: string
  direction: Direction
  points: TrackPoint[]
  stats: CourseStats
  /** The first is for type and shapes, the second for the graph paper. */
  colors: CourseColors
  fonts: Fonts
  width: number
  height: number
  turnSeconds: number
  /** How thick the course is on the map. */
  lineWidth: number
}

/** Black or white, whichever reads better on a hex color. */
function readableOn(color: string) {
  const [r, g, b] = [1, 3, 5].map((i) => (parseInt(color.slice(i, i + 2), 16) / 255) ** 2.2)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.12 ? '#000' : '#ececec'
}

/** From 0 to 1, always the same for the same cell. */
const noise = (column: number, row: number) => {
  const n = Math.sin(column * 127.1 + row * 311.7) * 43758.5453
  return n - Math.floor(n)
}

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0)

export function createFilm(options: Options): Film {
  const { width, height, colors, fonts, direction, turnSeconds, lineWidth } = options
  const ink = colors.start
  const grid = colors.end
  const on = readableOn(ink)
  const isReverse = direction === 'reverse'

  const courseAt = TITLE_SECONDS
  const tipAt = courseAt + SPREAD_AT
  const bumpAt = tipAt + turnSeconds - FLOOD_SECONDS
  const seconds = turnSeconds + FILM_EXTRA_SECONDS

  /* ---- The name ---- */

  const type = { family: fonts.display, width: width - MARGIN * 2 }
  const name = setName(options.name, { ...type, color: ink, maxHeight: height * 0.6 })
  const banner = setRow(direction, { ...type, color: on, bar: ink })
  const drawMovingRow = createBlur()

  const nameHeight = sum(name.map((row) => heightOf(row, 1)))
  const nameTop = Math.round((height + GAP - nameHeight) / 2)

  /** From the name outwards. `distance` is how far each one is from it, up to 1 at the edge of the frame. */
  const setEchoes = (row: Row, shares: number[]) =>
    shares.map((share, i) => ({ row, share, height: heightOf(row, share), distance: (i + 1) / shares.length }))
  // The name stays in the middle, and its echoes and the direction's fill the frame above and below it.
  // Over a name with several lines, one big echo would read as one more line.
  const above = setEchoes(name[0], echoShares(nameTop - GAP, name[0], name.length > 1 ? 2 : 1))
  const spaceBelow = height - nameTop - nameHeight - heightOf(banner, 1)
  const below = setEchoes(banner, [1, ...echoShares(spaceBelow, banner)])

  /** Where every row is, and between which heights it shows. Echoes that aren't out yet show between none. */
  function placeTitle(time: number) {
    const leaveAt = TITLE_SECONDS - LEAVE_SECONDS - LEAVE_SPREAD
    const left = (distance: number) =>
      MARGIN - width * progress(time, leaveAt + distance * LEAVE_SPREAD, LEAVE_SECONDS) ** 2
    const open = (distance: number) =>
      1 - (1 - progress(time, ECHO_AT + distance * ECHO_SPREAD, ECHO_SECONDS)) ** 2

    const rows: { row: Row; share: number; at: Point; from: number; to: number }[] = []
    let [top, bottom] = [nameTop, nameTop]
    for (const row of name) {
      rows.push({ row, share: 1, at: [left(0), bottom], from: 0, to: height })
      bottom += heightOf(row, 1)
    }
    // Each echo comes out from behind the one before it, and pushes the rest along.
    for (const { row, share, distance, height: full } of above) {
      const edge = top - full * open(distance)
      rows.push({ row, share, at: [left(distance), edge], from: 0, to: edge < top ? top : 0 })
      top = edge
    }
    for (const { row, share, distance, height: full } of below) {
      const edge = bottom + full * open(distance)
      rows.push({ row, share, at: [left(distance), edge - full], from: bottom, to: edge > bottom ? height : 0 })
      bottom = edge
    }
    return rows
  }

  /** The name, whose echoes come out of it. Then they all leave to the left, the name first. */
  function drawTitle(ctx: CanvasRenderingContext2D, t: number) {
    const [before, now, after] = [t - SHUTTER / 2, t, t + SHUTTER / 2].map(placeTitle)
    now.forEach(({ row, share, from, to }, i) => {
      if (to <= from) return
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, from, width, to - from)
      ctx.clip()
      drawMovingRow(ctx, row, before[i].at, after[i].at, share)
      ctx.restore()
    })
  }

  /* ---- The course ---- */

  const line = createLine(options.points, isReverse)
  const cell = width / COLUMNS
  // Cut off evenly at the top and bottom when it doesn't fit.
  const gridTop = height % cell ? ((height % cell) - cell) / 2 : 0
  const gridRows = Math.ceil((height - gridTop) / cell)
  const isTall = height > width * 1.5

  const rowCount = countRows(options.stats)
  const labelCells = Math.max(3, isTall ? Math.ceil(rowCount * 1.25) : rowCount)
  // Instagram puts its own buttons and captions over the bottom of a reel.
  const labelBottom = gridTop + cell * (gridRows - (isTall ? 5 : 2))
  const label = {
    x: cell,
    y: labelBottom - labelCells * cell,
    width: width - cell * 2,
    height: labelCells * cell,
  }
  const drawLabel = createLabel(options.stats, label, { ink, on }, fonts)

  const flatRadius = Math.min(width, height) * 0.41
  const room = { top: cell * (isTall ? 2.75 : 0.6), bottom: label.y }
  const radius = Math.min(width * 0.4, (room.bottom - room.top) * 0.55)
  const top = room.top + radius * SQUASH
  const layers = clamp(Math.round((room.bottom - top) / LAYER_STEP) + 1, 6, MAX_LAYERS)
  const layerStep = (room.bottom - top) / (layers - 1)

  // One turn for the stack and the map together.
  const bearing = (t: number) => turnFromRest(t - tipAt, turnSeconds)

  function drawGrid(ctx: CanvasRenderingContext2D, t: number) {
    const since = t - GRID_AT
    ctx.fillStyle = grid
    for (let i = 0; i <= COLUMNS; i++) {
      ctx.fillRect(i * cell, 0, GRID_LINE, height * easeOut(progress(since, i * 0.008, 0.2)))
    }
    for (let i = 0; i <= gridRows; i++) {
      const length = width * easeOut(progress(since, i * 0.005, 0.2))
      ctx.fillRect(width - length, gridTop + i * cell, length, GRID_LINE)
    }
  }

  /** The graph paper, until the layers knock it away from the middle, with the map behind it. */
  function drawPaper(ctx: CanvasRenderingContext2D, t: number) {
    // Fastest at first, like a blast.
    const gone = 1 - (1 - progress(t, REVEAL_AT, REVEAL_SECONDS)) ** 3
    if (gone === 0) {
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, width, height)
      drawGrid(ctx, t)
    } else if (gone < 1) {
      const [middleX, middleY] = [(COLUMNS - 1) / 2, (gridRows - 1) / 2]
      const furthest = Math.hypot(middleX, middleY)
      const distance = (column: number, row: number) => Math.hypot(column - middleX, row - middleY) / furthest
      fillCells(ctx, '#000', (column, row) => distance(column, row) * 0.65 + noise(column, row) * 0.3 >= gone, true)
    }
  }

  function drawCourse(ctx: CanvasRenderingContext2D, t: number, project: Project) {
    drawPaper(ctx, t)
    if (!line || t > HIT_AT + FADE_SECONDS) return

    const tip = tipOver(t - SPREAD_AT)
    // How far a layer has come down, from the top one at 0 to the bottom one at 1. Faster and faster, so
    // they hit hard.
    const foldOf = (depth: number) => progress(t, FOLD_AT, HIT_AT - PILE_SECONDS * depth - FOLD_AT) ** 3
    const fold = foldOf(0)
    const angle = (-bearing(t + courseAt) * Math.PI) / 180
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
    const scale = mix(flatRadius, radius, tip)
    const middle = mix(height / 2, top, tip)
    const squash = mix(1, SQUASH, tip)
    const onMap = fold > 0 ? project(line.points) : null
    // They all land exactly on the map's line.
    const place = (layer: number) => {
      const landed = foldOf(layer / (layers - 1))
      return line.flat.map(([x, y], i): Point => {
        const at: Point = [
          width / 2 + (x * cos - y * sin) * scale,
          middle + (x * sin + y * cos) * scale * squash + layer * layerStep * tip,
        ]
        return onMap ? [mix(at[0], onMap[i][0], landed), mix(at[1], onMap[i][1], landed)] : at
      })
    }

    ctx.save()
    ctx.strokeStyle = ink
    ctx.lineJoin = ctx.lineCap = 'round'
    if (tip > 0 && fold < 1) {
      ctx.lineWidth = 3
      for (let i = layers - 1; i > 0; i--) strokeLine(ctx, line, place(i))
    }
    const layer = place(0)
    ctx.lineWidth = lineWidth * mix(1, STACK_LINE, tip)
    ctx.globalAlpha = 1 - progress(t, HIT_AT, FADE_SECONDS)
    const drawn = progress(t, TRACE_AT, SPREAD_AT - TRACE_AT)
    strokeLine(ctx, line, layer, 0, drawn)
    ctx.restore()
    drawDot(ctx, pointAt(line, layer, drawn), t)
    drawRunner(ctx, layer, t)
    drawLabel(ctx, t - LABEL_AT, fold)
  }

  /** Leads the line as it's drawn, then shrinks away as the layers spread. */
  function drawDot(ctx: CanvasRenderingContext2D, [x, y]: Point, t: number) {
    const size = progress(t, TRACE_AT, 0.12) * (1 - progress(t, SPREAD_AT, 0.15))
    if (size === 0) return
    ctx.fillStyle = ink
    ctx.beginPath()
    ctx.arc(x, y, lineWidth * DOT_SIZE * size, 0, Math.PI * 2)
    ctx.fill()
  }

  /** A light that rides the line in the direction of the race. */
  function drawRunner(ctx: CanvasRenderingContext2D, points: Point[], t: number) {
    const since = t - SPREAD_AT
    if (!line || since < 0 || t > FOLD_AT) return
    const head = (since / 1.8) % 1
    ctx.save()
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = lineWidth * STACK_LINE
    ctx.lineJoin = ctx.lineCap = 'round'
    strokeLine(ctx, line, points, Math.max(head - 0.09, 0), head)
    if (line.closed && since > 1.8 && head < 0.09) strokeLine(ctx, line, points, 0.91 + head, 1)
    ctx.restore()
  }

  /** Fills the squares of the graph paper that `isOn` picks. */
  function fillCells(ctx: CanvasRenderingContext2D, color: string, isOn: (column: number, row: number) => boolean, ruled: boolean) {
    for (let row = 0; row < gridRows; row++) {
      for (let column = 0; column < COLUMNS; column++) {
        if (!isOn(column, row)) continue
        const [x, y] = [column * cell, gridTop + row * cell]
        ctx.fillStyle = color
        ctx.fillRect(x, y, cell + 0.5, cell + 0.5)
        if (!ruled) continue
        ctx.fillStyle = grid
        ctx.fillRect(x, y, cell, GRID_LINE)
        ctx.fillRect(x, y, GRID_LINE, cell)
        ctx.fillRect(x + cell, y, GRID_LINE, cell)
        ctx.fillRect(x, y + cell, cell, GRID_LINE)
      }
    }
  }

  /* ---- The bump ---- */

  const site: Row[] = ['RallyKat', '.nyc'].map((text) =>
    setRow(text, { ...type, width: width - cell * 2, maxHeight: height * 0.27, color: on }),
  )
  const siteShares = [1, 1, 0.45, 0.32, 0.21, 0.13]

  function drawBump(ctx: CanvasRenderingContext2D, t: number) {
    const flood = t / FLOOD_SECONDS
    // From the edges to the middle.
    const [middleX, middleY] = [(COLUMNS - 1) / 2, (gridRows - 1) / 2]
    const depth = (column: number, row: number) =>
      1 - Math.max(Math.abs(column - middleX) / middleX, Math.abs(row - middleY) / middleY)
    fillCells(ctx, ink, (column, row) => depth(column, row) * 0.65 + noise(row, column) * 0.3 < flood, false)

    const rows = siteShares.map((_, i) => site[i] ?? site[site.length - 1])
    const shares = siteShares.map((share, i) => {
      const at = t - FLOOD_SECONDS * 0.8 - i * 0.07
      return at <= 0 ? 0 : share * spring(clamp(at / 0.9))
    })
    // Where they'll end up, so the first row doesn't move.
    let y = (height - sum(rows.map((row, i) => heightOf(row, siteShares[i])))) / 2
    rows.forEach((row, i) => {
      if (shares[i] > 0) y += drawRow(ctx, row, cell, y, shares[i])
    })
  }

  return {
    seconds,
    mapAt: courseAt + HIT_AT + FADE_SECONDS,
    titleAt: 0.67,
    statsAt: courseAt + FOLD_AT - 0.05,
    camera: (t) => ({
      bearing: bearing(t),
      visible: t >= courseAt + REVEAL_AT && t < bumpAt + FLOOD_SECONDS,
      // The layers are still on their way down to it.
      hasCourse: t >= courseAt + HIT_AT,
    }),
    draw(ctx, t, project) {
      ctx.clearRect(0, 0, width, height)
      if (t >= bumpAt) return drawBump(ctx, t - bumpAt)
      if (t >= courseAt + GRID_AT) {
        drawCourse(ctx, t - courseAt, project)
      } else {
        ctx.fillStyle = '#000'
        ctx.fillRect(0, 0, width, height)
      }
      if (t < courseAt) drawTitle(ctx, t)
    },
  }
}
