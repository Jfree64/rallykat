import { seededRandom } from './random'

// Liquid's still version: stripes pushed around by a few whirlpools, as plain SVG. Works on the
// server and in link previews, and dozens can share a page.

type Point = [number, number]
type Whirl = { x: number; y: number; turn: number; reach: number }

// Points along each edge. Too few and tight swirls cut across themselves.
const STEPS = 72

function bend([x, y]: Point, whirls: Whirl[]): Point {
  for (const whirl of whirls) {
    const dx = x - whirl.x
    const dy = y - whirl.y
    const angle = whirl.turn * Math.exp(-(dx * dx + dy * dy) / (whirl.reach * whirl.reach))
    const sin = Math.sin(angle)
    const cos = Math.cos(angle)
    x = whirl.x + dx * cos - dy * sin
    y = whirl.y + dx * sin + dy * cos
  }
  return [x, y]
}

export function liquidPath(seed: string, width: number, height: number, stripes = 9): string {
  const random = seededRandom(seed)
  const span = Math.hypot(width, height)
  const whirls: Whirl[] = Array.from({ length: 4 }, () => ({
    x: random() * width,
    y: random() * height,
    turn: (random() > 0.5 ? 1 : -1) * (1.3 + random() * 1.5),
    reach: span * (0.13 + random() * 0.17),
  }))
  const slope = 0.5 + random() * 0.5
  const direction = random() > 0.5 ? 1 : -1
  const pitch = (span * 1.5) / stripes

  const edge = (offset: number): Point[] =>
    Array.from({ length: STEPS + 1 }, (_, i) => {
      const along = (i / STEPS - 0.5) * span * 1.7
      const cos = Math.cos(slope)
      const sin = Math.sin(slope) * direction
      return bend([width / 2 + along * cos - offset * sin, height / 2 + along * sin + offset * cos], whirls)
    })
  // Quadratics through the midpoints, so few points still read as a smooth curve.
  const curve = (points: Point[]) =>
    points
      .slice(1, -1)
      .map((point, i) => {
        const next = points[i + 2]
        return `Q${point.map(Math.round).join(' ')} ${Math.round((point[0] + next[0]) / 2)} ${Math.round((point[1] + next[1]) / 2)}`
      })
      .join('')

  return Array.from({ length: stripes }, (_, i) => {
    const start = (i - stripes / 2) * pitch
    const there = edge(start)
    const back = edge(start + pitch / 2).reverse()
    return `M${there[0].map(Math.round).join(' ')}${curve(there)}L${back[0].map(Math.round).join(' ')}${curve(back)}Z`
  }).join('')
}

type Props = { seed: string; width?: number; height?: number; stripes?: number; className?: string }

export default function LiquidPattern({ seed, width = 300, height = 400, stripes, className }: Props) {
  return (
    <svg
      className={className}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <path d={liquidPath(seed, width, height, stripes)} fill="currentColor" />
    </svg>
  )
}
