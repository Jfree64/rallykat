import type { ReactNode } from 'react'
import s from './RiderCover.module.css'

type Props = {
  src: string | null
  alt: string
  /** A few letters set large behind the fallback, like a race number. */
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

// The bike photo, or a graphic in the inherited rider color when there isn't one.
export default function RiderCover({ src, alt, mark, className, children }: Props) {
  return (
    <div className={`${s.cover} ${src ? '' : s.fallback} ${className ?? ''}`}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- already resized on upload
        <img className={s.photo} src={src} alt={alt} fetchPriority="high" />
      ) : (
        <span className={s.mark} aria-hidden="true">
          {mark}
        </span>
      )}
      {children}
    </div>
  )
}
