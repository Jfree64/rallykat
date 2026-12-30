'use client'

import { useId } from 'react'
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

/** Where each copy of the course goes, and which one is drawn thicker. */
function arrange(variant: Variant, random: () => number): { viewBox: string; copies: string[]; solid?: number } {
  if (variant === 'stack') {
    const layers = 13
    return {
      viewBox: '-30 -36 160 172',
      // Laid flat and seen from above at an angle.
      copies: Array.from(
        { length: layers },
        (_, i) => `translate(50 ${104 - i * 9}) scale(0.92 0.46) rotate(-38) translate(-50 -50)`,
      ),
      solid: layers - 1,
    }
  }
  if (variant === 'echo') {
    const copies = 9
    return {
      viewBox: '-8 -8 116 116',
      copies: Array.from({ length: copies }, (_, i) => {
        const scale = 1 - i / (copies + 1)
        return `translate(50 50) rotate(${i * 7}) scale(${scale.toFixed(3)}) translate(-50 -50)`
      }),
      solid: 0,
    }
  }
  const copies = 9 + Math.floor(random() * 4) * 3
  return {
    viewBox: '-22 -22 144 144',
    copies: Array.from({ length: copies }, (_, i) => `rotate(${(i * 360) / copies} 50 50)`),
  }
}

/**
 * A race's own mark, drawn by repeating its real course: spun around its middle, stacked up in
 * layers, or shrinking into itself. Drawn in currentColor. A client component for the same reason as
 * LiquidPattern.
 */
export default function CourseMark({ course, seed, variant, className }: Props) {
  const id = useId()
  const random = seededRandom(seed)
  const pick = VARIANTS[Math.floor(random() * VARIANTS.length)]
  const { viewBox, copies, solid } = arrange(variant ?? pick, random)

  return (
    <svg className={className ? `${s.mark} ${className}` : s.mark} viewBox={viewBox} aria-hidden="true" focusable="false">
      <defs>
        <path id={id} d={`M${course.map(([x, y]) => `${x} ${y}`).join('L')}`} vectorEffect="non-scaling-stroke" />
      </defs>
      {copies.map((transform, i) => (
        <use key={i} href={`#${id}`} className={i === solid ? s.solid : undefined} transform={transform} />
      ))}
    </svg>
  )
}
