import type { CSSProperties, ReactNode } from 'react'
import { DIFFICULTIES } from '../../../cms/utils/courseOptions'
import Fit from '../../components/acid/Fit'
import s from './page.module.css'

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

function Difficulty({ value }: { value: string }) {
  const level = DIFFICULTIES.findIndex((option) => option.value === value) + 1
  return (
    <>
      {capitalize(value)}
      {level > 0 && (
        <svg className={s.meter} viewBox="0 0 74 14" aria-hidden="true" focusable="false">
          {DIFFICULTIES.map((option, i) => (
            <rect key={option.value} x={i * 20 + 1} y="1" width="12" height="12" fill={i < level ? 'currentColor' : 'none'} />
          ))}
        </svg>
      )}
    </>
  )
}

interface Props {
  className: string
  /** In feet. */
  length: number | null
  /** The course's name, when it isn't the race's too. */
  course?: string | null
  type?: string | null
  difficulty?: string | null
  series?: string | null
  date: string | null
  dateTime?: string
}

/** The race's details, laid out like the rating box on a movie poster. Only what's known. */
export default function CourseLabel({ className, length, course, type, difficulty, series, date, dateTime }: Props) {
  const when = date && <time dateTime={dateTime}>{date}</time>
  const rows: [string, ReactNode][] = []
  if (course) rows.push(['Course', course])
  if (type) rows.push(['Type', capitalize(type)])
  if (difficulty) rows.push(['Difficulty', <Difficulty key="difficulty" value={difficulty} />])
  if (series) rows.push(['Series', series])
  if (length && when) rows.push(['Date', when])
  if (!length && !when && rows.length === 0) return null

  return (
    <dl
      className={[
        className,
        s.labelBox,
        rows.length < 3 && s.short,
        rows.length === 2 && s.pair,
        rows.length === 0 && s.alone,
        rows.length > 4 && s.full,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ '--rows': Math.max(rows.length, 1) } as CSSProperties}
    >
      {length ? (
        <div className={s.main}>
          <dt>Length</dt>
          <dd>
            <Fit wide={6} narrow={6}>
              {length.toLocaleString('en-US')}
            </Fit>
            <span className={s.unit}> feet</span>
          </dd>
        </div>
      ) : (
        date && (
          <div className={s.main}>
            <dt>Date</dt>
            <dd>
              <time dateTime={dateTime}>
                {/* Always the day over the year. */}
                <Fit wide={6} narrow={6}>
                  {date}
                </Fit>
              </time>
            </dd>
          </div>
        )
      )}
      {rows.map(([label, value]) => (
        <div key={label} className={s.row}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
