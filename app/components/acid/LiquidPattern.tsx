'use client'

import { liquidPath } from './liquidPath'

type Props = { seed: string; width?: number; height?: number; stripes?: number; className?: string }

/**
 * Liquid's still version: stripes pushed around by a few whirlpools, as plain SVG. Dozens can share a
 * page. It's a client component so that pages send its few props along, not a second copy of the path.
 */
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
