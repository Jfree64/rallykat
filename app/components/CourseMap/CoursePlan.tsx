import type { CourseShape } from '../../utils/courseShape'

/** A course as a line drawing, seen from above. Drawn in currentColor. */
export default function CoursePlan({ shape, className }: { shape: CourseShape; className?: string }) {
  return (
    <svg className={className} viewBox="-6 -6 112 112" aria-hidden="true" focusable="false">
      <path
        d={`M${shape.map(([x, y]) => `${x} ${y}`).join('L')}`}
        pathLength={1}
        fill="none"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
