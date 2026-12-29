import type { ReactNode } from 'react'
import LiquidPattern from '../acid/LiquidPattern'
import s from './RiderCover.module.css'

type Props = {
  src: string | null
  alt: string
  /** A few letters that decide the pattern when there's no photo. */
  mark: string
  className?: string
  children?: ReactNode
}

/** Up to two initials, for riders without a 3-letter handle. */
export function initials(name: string): string {
  const words = name.replace(/^@/, '').match(/[\p{L}\p{N}]+/gu) ?? []
  return words
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('')
    .toUpperCase()
}

// The bike photo as a one-ink halftone in the rider's color, or a pattern in it when there isn't one.
export default function RiderCover({ src, alt, mark, className, children }: Props) {
  return (
    <div className={className ? `${s.cover} ${className}` : s.cover}>
      {src ? (
        <span className={s.print}>
          {/* eslint-disable-next-line @next/next/no-img-element -- already resized on upload */}
          <img className={s.photo} src={src} alt={alt} fetchPriority="high" />
        </span>
      ) : (
        <LiquidPattern seed={mark} width={900} height={400} stripes={9} className={s.pattern} />
      )}
      {children}
    </div>
  )
}
