import type { ReactNode } from 'react'
import s from './LinePrint.module.css'

/** How light each step from black to white prints. For night shots: the sky goes black and the riders come up out of the dark. */
export const PRINT_TONES = [0, 0.07, 0.4, 0.56, 0.68, 0.8, 0.92, 1, 1]

type Props = {
  /** Off, it's just the tones. */
  lines?: boolean
  /** The picture: one element. */
  children: ReactNode
}

/** Prints an image or video in one ink (--print-ink, or --ink), as lines that get thicker where it's lighter. Fills its parent. */
export default function LinePrint({ lines = true, children }: Props) {
  const table = PRINT_TONES.join(' ')
  return (
    <span className={s.print}>
      <svg className={s.tones} aria-hidden="true" focusable="false">
        <filter id="print-tones" colorInterpolationFilters="sRGB">
          <feColorMatrix type="matrix" values=".5 .4 .1 0 0  .5 .4 .1 0 0  .5 .4 .1 0 0  0 0 0 1 0" />
          <feComponentTransfer>
            <feFuncR type="table" tableValues={table} />
            <feFuncG type="table" tableValues={table} />
            <feFuncB type="table" tableValues={table} />
          </feComponentTransfer>
        </filter>
      </svg>
      <span className={lines ? `${s.picture} ${s.lines}` : s.picture}>{children}</span>
    </span>
  )
}
