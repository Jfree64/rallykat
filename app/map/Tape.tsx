import type { CourseColors } from '../components/CourseMap/course'
import s from './page.module.css'

const STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10_000, 20_000, 50_000, 100_000]
const MAX_MARKS = 75

type Props = {
  /** What it measures, in feet or seconds. */
  length: number
  colors: CourseColors
  /** Units per mark. Worked out from the length when left out. */
  step?: number
  /** From 0 to 1. Marks past this are only outlined in the second ink. */
  done?: number
}

/** A measuring tape as long as the course, in the course's colors. Every tenth mark has a number. */
export default function Tape({ length, colors, step, done = 1 }: Props) {
  const size = step ?? STEPS.find((n) => length / n <= MAX_MARKS) ?? length / MAX_MARKS
  const marks = Array.from({ length: Math.ceil(length / size) }, (_, i) => i)

  // Same blend as the line on the map: color 1 at both ends, color 2 halfway.
  const color = (at: number) =>
    at < done
      ? `color-mix(in srgb, ${colors.end} ${Math.round((1 - Math.abs(2 * at - 1)) * 100)}%, ${colors.start})`
      : 'var(--ink-2)'

  return (
    <div className={s.tape} aria-hidden="true">
      <svg viewBox={`0 0 ${Math.max(length, 1)} 10`} preserveAspectRatio="none" shapeRendering="crispEdges">
        {marks.map((i) => {
          const height = i % 10 === 0 ? 10 : i % 5 === 0 ? 7 : 4.5
          const start = i * size
          return (
            <rect
              key={i}
              x={start}
              y={0}
              width={Math.min(size * 0.6, length - start)}
              height={height}
              style={{ fill: color(start / length) }}
            />
          )
        })}
      </svg>
      <p>
        {marks
          // No room for a number at the very end.
          .filter((i) => i % 10 === 0 && (i * size) / length < 0.93)
          .map((i) => (
            <span key={i} style={{ left: `${((i * size) / length) * 100}%` }}>
              {(i * size).toLocaleString()}
            </span>
          ))}
      </p>
    </div>
  )
}
