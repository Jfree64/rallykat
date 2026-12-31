import { seededRandom } from './random'

// The drawing behind LiquidPattern. It's on its own because link previews draw it on the server,
// which can't call into a client component's file.

type Point = [number, number]
export type Whirl = { x: number; y: number; turn: number; reach: number }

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

// Whole numbers put visible corners in the curves.
const round = (value: number) => Number(value.toFixed(1))

/** What bends the stripes, and which way they run. The foil on rider cards is engraved with the same ones. */
export function liquidShape(seed: string, width: number, height: number): { whirls: Whirl[]; slope: number } {
  const random = seededRandom(seed)
  const span = Math.hypot(width, height)
  const whirls: Whirl[] = Array.from({ length: 4 }, () => ({
    x: random() * width,
    y: random() * height,
    turn: (random() > 0.5 ? 1 : -1) * (1.3 + random() * 1.5),
    reach: span * (0.13 + random() * 0.17),
  }))
  const slope = 0.5 + random() * 0.5
  return { whirls, slope: random() > 0.5 ? slope : -slope }
}

export function liquidPath(seed: string, width: number, height: number, stripes = 9): string {
  const { whirls, slope } = liquidShape(seed, width, height)
  const span = Math.hypot(width, height)
  const pitch = (span * 1.5) / stripes

  const edge = (offset: number): Point[] =>
    Array.from({ length: STEPS + 1 }, (_, i) => {
      const along = (i / STEPS - 0.5) * span * 1.7
      const cos = Math.cos(slope)
      const sin = Math.sin(slope)
      return bend([width / 2 + along * cos - offset * sin, height / 2 + along * sin + offset * cos], whirls)
    })
  // Quadratics through the midpoints, so few points still read as a smooth curve. Each is measured from
  // the end of the one before, which takes a third less text than positions would.
  const curve = (points: Point[]) => {
    let [x, y] = points[0].map(round)
    const from = (point: number[]) => `${round(point[0] - x)} ${round(point[1] - y)}`
    return points
      .slice(1, -1)
      .map((point, i) => {
        const next = points[i + 2]
        const end = [round((point[0] + next[0]) / 2), round((point[1] + next[1]) / 2)]
        const step = `q${from(point)} ${from(end)}`
        ;[x, y] = end
        return step
      })
      .join('')
      .replace(/ -/g, '-')
      .replace(/\b0\./g, '.')
  }

  return Array.from({ length: stripes }, (_, i) => {
    const start = (i - stripes / 2) * pitch
    const there = edge(start)
    const back = edge(start + pitch / 2).reverse()
    return `M${there[0].map(round).join(' ')}${curve(there)}L${back[0].map(round).join(' ')}${curve(back)}Z`
  }).join('')
}
