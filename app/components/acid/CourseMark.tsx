import type { CourseShape } from '../../lib/courseShape'
import { seededRandom } from './random'
import s from './CourseMark.module.css'

type Variant = 'rosette' | 'stack' | 'echo'
const VARIANTS: Variant[] = ['rosette', 'stack', 'echo']

type Props = {
  course: CourseShape
  /** Picks the variant and its details. Use the race's id. */
  seed: string
  variant?: Variant
  className?: string
}

const toPath = (course: CourseShape) => `M${course.map(([x, y]) => `${x} ${y}`).join('L')}`

/**
 * A race's own mark, drawn by repeating its real course: spun around its middle, stacked up in
 * layers, or shrinking into itself. Drawn in currentColor.
 */
export default function CourseMark({ course, seed, variant, className }: Props) {
  const random = seededRandom(seed)
  const pick = VARIANTS[Math.floor(random() * VARIANTS.length)]
  const kind = variant ?? pick
  const d = toPath(course)
  const classes = className ? `${s.mark} ${className}` : s.mark

  if (kind === 'stack') {
    const layers = 13
    return (
      <svg className={classes} viewBox="-30 -36 160 172" aria-hidden="true" focusable="false">
        {Array.from({ length: layers }, (_, i) => (
          <path
            key={i}
            className={i === layers - 1 ? s.solid : undefined}
            d={d}
            // Laid flat and seen from above at an angle.
            transform={`translate(50 ${104 - i * 9}) scale(0.92 0.46) rotate(-38) translate(-50 -50)`}
          />
        ))}
      </svg>
    )
  }

  if (kind === 'echo') {
    const copies = 9
    return (
      <svg className={classes} viewBox="-8 -8 116 116" aria-hidden="true" focusable="false">
        {Array.from({ length: copies }, (_, i) => {
          const scale = 1 - i / (copies + 1)
          return (
            <path
              key={i}
              className={i === 0 ? s.solid : undefined}
              d={d}
              transform={`translate(50 50) rotate(${i * 7}) scale(${scale.toFixed(3)}) translate(-50 -50)`}
            />
          )
        })}
      </svg>
    )
  }

  const copies = 9 + Math.floor(random() * 4) * 3
  return (
    <svg className={classes} viewBox="-22 -22 144 144" aria-hidden="true" focusable="false">
      {Array.from({ length: copies }, (_, i) => (
        <path key={i} d={d} transform={`rotate(${(i * 360) / copies} 50 50)`} />
      ))}
    </svg>
  )
}
