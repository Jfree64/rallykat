import type { CSSProperties, ElementType } from 'react'
import { fitLines, type FittedLine } from './fitText'
import s from './Fit.module.css'

type Props = {
  children: string
  as?: ElementType
  id?: string
  className?: string
  /** What screen readers say, when it isn't the text itself. */
  label?: string
  /** Most a line can hold before it breaks, in em. Lower means bigger type and more lines. */
  wide?: number
  /** The same, on phones. */
  narrow?: number
  /** Letter spacing in em. */
  tracking?: number
  /** Copies stacked under the last line, each cut off higher up. */
  slices?: number
  /** The same, on phones. */
  narrowSlices?: number
  /** Draws the lines in from the left on load. For the page title. */
  print?: boolean
}

const lineStyle = (line: FittedLine) => ({ '--em': line.em.toFixed(4), '--start': line.start.toFixed(3) }) as CSSProperties

function Lines({ lines, slices, className }: { lines: FittedLine[]; slices: number; className: string }) {
  const last = lines[lines.length - 1]
  return (
    <span className={`${s.lines} ${className}`} aria-hidden="true">
      {lines.map((line, i) => (
        <span key={i} className={s.line} style={lineStyle(line)}>
          {line.text}
        </span>
      ))}
      {Array.from({ length: slices }, (_, i) => (
        <span
          key={`slice-${i}`}
          className={`${s.line} ${s.slice}`}
          style={{ ...lineStyle(last), '--cut': (0.52 + (i - (slices - 1) / 2) * 0.2).toFixed(2) } as CSSProperties}
        >
          {last.text}
        </span>
      ))}
    </span>
  )
}

/**
 * Display type set like a poster: every line is sized to run the full width of the container.
 * It's worked out from the font's own metrics, so it's right in the first paint. Cap it with
 * --fit-max on the element.
 */
export default function Fit({
  children,
  as: Tag = 'span',
  id,
  className,
  label,
  wide = 12,
  narrow = 6.5,
  tracking = -0.02,
  slices = 0,
  narrowSlices = slices,
  print = false,
}: Props) {
  const wideLines = fitLines(children, wide, tracking)
  const narrowLines = fitLines(children, narrow, tracking)
  const same = wideLines.length === narrowLines.length && slices === narrowSlices

  return (
    <Tag id={id} className={[s.fit, print && s.print, className].filter(Boolean).join(' ')} style={{ '--tracking': `${tracking}em` }}>
      <span className={s.srOnly}>{label ?? children}</span>
      {same ? (
        <Lines lines={wideLines} slices={slices} className="" />
      ) : (
        <>
          <Lines lines={wideLines} slices={slices} className={s.wide} />
          <Lines lines={narrowLines} slices={narrowSlices} className={s.narrow} />
        </>
      )}
    </Tag>
  )
}
