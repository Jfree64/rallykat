import Link from 'next/link'
import type { CSSProperties } from 'react'
import type { RaceHeat, RaceResult } from '../../lib/sanity'
import { totalPoints } from '../../lib/points/scoring.ts'
import SectionTitle from './SectionTitle'
import Tally from './Tally'
import Ticks from './Ticks'
import { groupBySeries } from './stats'
import page from './index.module.css'
import s from './Results.module.css'

const dayFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' })

function formatDay(value: string | null): string | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : dayFormat.format(date)
}

/** Every race as a line on a printed results sheet. Solid ink marks a podium. */
export default function Results({ races }: { races: RaceResult[] }) {
  return (
    <section className={page.section} aria-labelledby="rider-results">
      <SectionTitle id="rider-results">Results</SectionTitle>
      {groupBySeries(races).map(({ series, races: group }, i) => (
        <div key={series ?? ''} className={s.series}>
          {series && <h3 className={s.seriesName}>{series}</h3>}
          <ul className={s.races}>
            {group.map((race, j) => (
              <Race key={race._id} race={race} defaultOpen={i === 0 && j === 0} />
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}

const countPoints = (points: number) => `${points} ${points === 1 ? 'pt' : 'pts'}`

const PLACE = /^(\d)(st|nd|rd)$/

function Result({ race }: { race: RaceResult }) {
  if (!race.result) return <span className={s.result} aria-hidden="true">–</span>
  const place = race.result.match(PLACE)
  return (
    <span className={race.podium ? `${s.result} ${s.podium}` : s.result}>
      {place ? (
        <span className={s.place}>
          {place[1]}
          <span className={s.placeSuffix}>{place[2]}</span>
        </span>
      ) : (
        race.result
      )}
    </span>
  )
}

function Race({ race, defaultOpen }: { race: RaceResult; defaultOpen: boolean }) {
  const date = formatDay(race.date)
  const count = race.heats.length
  const wins = race.heats.filter((heat) => heat.won).length
  const grid = {
    // At least five, so a single heat isn't stretched across the page.
    '--columns': Math.max(5, count + 1),
    // The link takes what's left of the last row, in that many columns or in four.
    '--link': count + 1,
    '--link-of-4': (count % 4) + 1,
  } as CSSProperties
  return (
    <li>
      {/* <details> works before (and without) JavaScript, and find-in-page opens it. */}
      <details className={race.result === '1st' ? `${s.race} ${s.winner}` : s.race} open={defaultOpen}>
        <summary className={s.summary}>
          <Result race={race} />
          <span className={s.title}>
            <span className={s.raceName}>{race.name}</span>
            {date && <span className={s.date}>{date}</span>}
            {race.points && <span className={s.date}>{countPoints(totalPoints(race.points))}</span>}
          </span>
          {count > 0 && (
            <>
              <Ticks heats={race.heats} className={s.ticks} />
              <span className={s.record}>
                <Tally wins={wins} losses={count - wins} />
              </span>
            </>
          )}
          <svg className={s.plus} viewBox="0 0 30 30" aria-hidden="true" focusable="false">
            <path d="M0 11h30v8H0z" />
            <path className={s.plusStem} d="M11 0h8v30h-8z" />
          </svg>
        </summary>
        <div className={s.detail} style={grid}>
          <ol className={s.heats}>
            {race.heats.map((heat, i) => (
              <Heat key={i} heat={heat} />
            ))}
          </ol>
          {race.points && race.points.bonusPoints !== 0 && (
            <p className={s.bonus}>
              {countPoints(race.points.points)} for the race, {race.points.bonusPoints > 0 && '+'}
              {race.points.bonusPoints} bonus
              {race.points.bonusReason && ` for “${race.points.bonusReason}”`}
            </p>
          )}
          {race.slug && (
            <Link className={s.eventLink} href={`/events/${race.slug}`} prefetch={false}>
              Bracket and course
              <span className={page.srOnly}> for {race.name}</span>
            </Link>
          )}
        </div>
      </details>
    </li>
  )
}

function Heat({ heat }: { heat: RaceHeat }) {
  return (
    <li className={heat.won ? `${s.heat} ${s.won}` : s.heat}>
      <span className={s.round}>
        {heat.label}
        {heat.redemption && ' Redemption'}
      </span>
      <span className={s.opponents}>
        {heat.opponents.length > 0 && 'vs '}
        {heat.opponents.map((opponent, j) => (
          <span key={opponent._id}>
            {j > 0 && ', '}
            <Link className={s.opponent} href={`/players/${opponent.slug ?? opponent._id}`} prefetch={false}>
              {opponent.name}
            </Link>
          </span>
        ))}
      </span>
      <span className={s.outcome}>{heat.won ? 'Won' : 'Lost'}</span>
    </li>
  )
}
