import type { CSSProperties } from 'react'
import Link from 'next/link'
import { measure } from '../components/acid/fitText'
import { riderColorVars } from '../components/ProfileEditor/riderColor'
import type { Rider } from '../lib/riders'
import { billing, pointsWidth, type Layout, type Placement } from './billing'
import s from './page.module.css'

// One layout for each range of widths in page.module.css. The minimums are set for the narrow end
// of the range; the whole poster scales up from there. On phones nobody shares a line: rows have to
// be 44px tall for thumbs, and names small enough to sit side by side get lost in them.
const LAYOUTS: Record<'s' | 'm' | 'l', Layout> = {
  s: { minType: 9, minPoints: 4.8, alone: Infinity },
  m: { minType: 2.9, minPoints: 2.4, alone: 3 },
  l: { minType: 2.1, minPoints: 1.5, alone: 3 },
}

const cqi = (value: number) => `${value.toFixed(3)}cqi`

const placementVars = (key: string, points: number | null, { type, em, gap, alone, wrap }: Placement) => {
  const count = measure(String(points ?? 0))
  return {
  [`--type-${key}`]: cqi(type),
  [`--em-${key}`]: em.toFixed(3),
  // Their points end on the right margin too.
  [`--points-start-${key}`]: (alone ? count.start + count.em - pointsWidth(points) : count.start).toFixed(3),
  ...(alone && { [`--unit-${key}`]: 'right' }),
  // Someone alone on a line gets the gap before their points instead, so both margins stay straight.
  // It's a hair under, so rounding can't push the last rider onto the next line.
  [`--${alone ? 'lead' : 'gap'}-${key}`]: cqi(Math.max(gap - 0.03, 0)),
  ...(wrap && { [`--wrap-${key}`]: 'normal' }),
  }
}

interface Props {
  /** Ranked riders, best first. */
  riders: Rider[]
  labelledBy: string
}

/** The standings, billed like a gig poster: the better the rank, the bigger the name. */
export default function Lineup({ riders, labelledBy }: Props) {
  // The names they race under, as in the brackets.
  const names = riders.map((rider) => rider.nickname ?? rider.name)
  const billed = riders.map(({ rank, points }, i) => ({ rank: rank ?? 0, name: names[i], points }))
  const layouts = Object.entries(LAYOUTS).map(([key, layout]) => ({ key, places: billing(billed, layout) }))

  return (
    <ol className={s.lineup} role="list" aria-labelledby={labelledBy}>
      {riders.map((rider, i) => {
        const style = {
          ...riderColorVars(rider.color),
          '--i': i,
          '--start': measure(String(rider.rank)).start,
          '--points-em': pointsWidth(rider.points).toFixed(3),
          ...Object.assign({}, ...layouts.map(({ key, places }) => placementVars(key, rider.points, places[i]))),
        } as CSSProperties

        return (
          <li key={rider.id} className={s.entry} style={style}>
            <Link href={rider.href} prefetch={false} className={s.rider}>
              <span className={s.billing}>
                <span className={s.rank}>
                  <span className={s.srOnly}>Rank </span>
                  {rider.rank}
                </span>{' '}
                <span className={s.name}>{names[i]}</span>
              </span>{' '}
              {rider.points !== null && (
                <span className={s.points}>
                  <span className={s.count}>{rider.points}</span>{' '}
                  <span className={s.unit} aria-hidden="true">
                    {rider.points === 1 ? 'pt' : 'pts'}
                  </span>
                  <span className={s.srOnly}>{rider.points === 1 ? 'point' : 'points'}</span>
                </span>
              )}
            </Link>
          </li>
        )
      })}
    </ol>
  )
}
