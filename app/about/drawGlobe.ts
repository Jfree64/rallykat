import type { City } from './cities'
import { LAND, LAND_STEP } from './land'

export interface View {
  /** The longitude and latitude facing the viewer. */
  lon: number
  lat: number
}

export interface Inks {
  line: string
  paper: string
  font: string
}

const RAD = Math.PI / 180
/** Leans the axis over by as much as the real one. */
const LEAN = 23.4 * RAD
const GRID = 15
/** How much of each 3 degree band a stripe of land fills. */
const STRIPE = 0.27 * LAND_STEP

type Projected = [x: number, y: number, depth: number]

function projector(view: View, cx: number, cy: number, radius: number) {
  const sinLat = Math.sin(view.lat * RAD)
  const cosLat = Math.cos(view.lat * RAD)
  const sinLean = Math.sin(LEAN)
  const cosLean = Math.cos(LEAN)
  return (lon: number, lat: number): Projected => {
    const angle = (lon - view.lon) * RAD
    const ring = Math.cos(lat * RAD)
    const up = Math.sin(lat * RAD)
    const x = ring * Math.sin(angle)
    const y = cosLat * up - sinLat * ring * Math.cos(angle)
    const depth = sinLat * up + cosLat * ring * Math.cos(angle)
    return [cx + radius * (x * cosLean + y * sinLean), cy - radius * (y * cosLean - x * sinLean), depth]
  }
}

type Project = ReturnType<typeof projector>

/** Adds the half of a line that faces the viewer (side 1) or away (side -1) to the current path. */
function traceLine(ctx: CanvasRenderingContext2D, points: Projected[], side: 1 | -1) {
  let drawing = false
  points.forEach((point, i) => {
    const shows = point[2] * side >= 0
    if (i > 0 && shows !== drawing) {
      // Meets the edge of the globe somewhere along this piece.
      const before = points[i - 1]
      const t = before[2] / (before[2] - point[2])
      const x = before[0] + (point[0] - before[0]) * t
      const y = before[1] + (point[1] - before[1]) * t
      if (drawing) ctx.lineTo(x, y)
      else ctx.moveTo(x, y)
    }
    if (shows) {
      if (i === 0) ctx.moveTo(point[0], point[1])
      else ctx.lineTo(point[0], point[1])
    }
    drawing = shows
  })
}

function range(from: number, to: number, step: number): number[] {
  const count = Math.max(1, Math.ceil((to - from) / step))
  return Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count)
}

const LONGITUDES = range(-180, 180, 5)
const LATITUDES = range(-90, 90, 5)

/** Fills land as stripes along the lines of latitude, like an engraving. */
function drawLand(ctx: CanvasRenderingContext2D, project: Project) {
  ctx.beginPath()
  for (const [lat, ...edges] of LAND) {
    for (let i = 0; i < edges.length; i += 2) {
      const lons = range(edges[i], edges[i + 1], 3)
      let run: number[] = []
      const close = () => {
        if (run.length > 1) {
          run.forEach((lon, j) => {
            const [x, y] = project(lon, lat + STRIPE)
            if (j === 0) ctx.moveTo(x, y)
            else ctx.lineTo(x, y)
          })
          run.reverse().forEach((lon) => {
            const [x, y] = project(lon, lat - STRIPE)
            ctx.lineTo(x, y)
          })
          ctx.closePath()
        }
        run = []
      }
      for (const lon of lons) {
        if (project(lon, lat)[2] > 0) run.push(lon)
        else close()
      }
      close()
    }
  }
  ctx.fill()
}

export function drawGlobe(
  ctx: CanvasRenderingContext2D,
  size: { width: number; height: number },
  radius: number,
  view: View,
  inks: Inks,
  cities: City[],
  active: number | null,
) {
  const { width, height } = size
  const cx = width / 2
  const cy = height / 2
  const project = projector(view, cx, cy, radius)
  const line = Math.max(1.25, radius / 190)

  ctx.clearRect(0, 0, width, height)
  ctx.lineJoin = 'round'

  // Covers the grid behind.
  ctx.fillStyle = '#000'
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.fill()

  const lines: Projected[][] = []
  for (let lon = -180; lon < 180; lon += GRID) lines.push(LATITUDES.map((lat) => project(lon, lat)))
  for (let lat = -75; lat <= 75; lat += GRID) lines.push(LONGITUDES.map((lon) => project(lon, lat)))

  ctx.strokeStyle = inks.line
  for (const side of [-1, 1] as const) {
    ctx.lineWidth = side === 1 ? line : line * 0.5
    ctx.beginPath()
    for (const points of lines) traceLine(ctx, points, side)
    ctx.stroke()
  }

  ctx.fillStyle = inks.line
  drawLand(ctx, project)

  ctx.lineWidth = line * 2.5
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.stroke()

  drawCities(ctx, size, project, radius, inks, cities, active)
}

function drawCities(
  ctx: CanvasRenderingContext2D,
  { width, height }: { width: number; height: number },
  project: Project,
  radius: number,
  inks: Inks,
  cities: City[],
  active: number | null,
) {
  const dot = Math.max(4, radius / 55)
  const fontSize = Math.max(12, Math.round(radius / 20))
  ctx.font = `800 ${fontSize}px ${inks.font}`
  ctx.textBaseline = 'middle'

  const place = (city: City) => project(city.lon, city.lat)

  if (active !== null) {
    const [cityX, cityY, depth] = place(cities[active])
    if (depth > 0) {
      // Sights on the city, right across the picture. Whole pixels keep them sharp.
      const x = Math.round(cityX)
      const y = Math.round(cityY)
      ctx.strokeStyle = inks.paper
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(width, y)
      ctx.moveTo(x, 0)
      ctx.lineTo(x, height)
      ctx.stroke()
    }
  }

  // The picked one last, so a neighbor's dot can't cover it.
  const order = cities.map((_, i) => i).sort((a, b) => Number(a === active) - Number(b === active))
  order.forEach((i) => {
    const [x, y, depth] = place(cities[i])
    if (depth <= 0.05) return
    const r = i === active ? dot * 1.8 : dot
    ctx.beginPath()
    ctx.arc(x, y, r + 3, 0, Math.PI * 2)
    ctx.fillStyle = '#000'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = inks.paper
    ctx.fill()
  })

  cities.forEach((city, i) => {
    const [x, y, depth] = place(city)
    // Names would pile up at the edge, and only the picked one matters when there is one.
    if (depth <= 0.25 || (active !== null && i !== active)) return
    const w = ctx.measureText(city.name).width
    const h = fontSize * 1.5
    const boxWidth = w + fontSize * 0.8
    // Beside the dot, or clear of it when there's no room that side.
    const left = Math.min(x + dot * 2.2, width - boxWidth)
    const gap = left < x + dot * 2.2 ? dot * 2 : dot * 0.6
    const top = city.label === 'above' ? y - h - gap : y + gap
    ctx.fillStyle = inks.paper
    ctx.fillRect(left, top, boxWidth, h)
    ctx.fillStyle = '#000'
    ctx.fillText(city.name, left + fontSize * 0.4, top + h * 0.54)
  })
}
