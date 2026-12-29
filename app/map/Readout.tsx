import type { ReactNode } from 'react'
import s from './page.module.css'

type Props = {
  /** Null while there's nothing to show yet. */
  value: number | null
  unit: string
  /** Announce changes to screen readers. */
  live?: boolean
  /** What goes under it. */
  children?: ReactNode
}

/** The big number. Its cell never changes height, so nothing below it moves. */
export default function Readout({ value, unit, live = false, children }: Props) {
  const text = value === null ? '' : value.toLocaleString()

  return (
    <div className={s.readout}>
      <p className={s.figure} data-size={text.length > 6 ? 's' : text.length > 3 ? 'm' : 'l'} role={live ? 'status' : undefined}>
        {text && (
          <>
            <span>{text}</span> <span className={s.unit}>{unit}</span>
          </>
        )}
      </p>
      {children}
    </div>
  )
}
