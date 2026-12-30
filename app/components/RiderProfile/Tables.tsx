import Link from 'next/link'
import type { SeasonPoints } from '../../lib/points/types.ts'
import SectionTitle from './SectionTitle'
import Tally from './Tally'
import Ticks from './Ticks'
import { ordinalSuffix, type Rival } from './stats'
import s from './Tables.module.css'

/** `career` is every season added up. */
export function Seasons({ seasons, career }: { seasons: SeasonPoints[]; career: number | null }) {
  return (
    <section className={s.section} aria-labelledby="rider-seasons">
      <SectionTitle id="rider-seasons">Seasons</SectionTitle>
      <dl className={s.table}>
        {seasons.map((season) => (
          <div key={season.key} className={s.row}>
            <dt>
              {season.name}
              {season.rank && (
                <span className={s.note}>
                  {season.rank}
                  {ordinalSuffix(season.rank)} place
                </span>
              )}
            </dt>
            <dd>
              <span className={s.number}>{season.points}</span>
              <span className={s.unit}> pts</span>
            </dd>
          </div>
        ))}
        {career !== null && (
          <div className={`${s.row} ${s.total}`}>
            <dt>All-time</dt>
            <dd>
              <span className={s.number}>{career}</span>
              <span className={s.unit}> pts</span>
            </dd>
          </div>
        )}
      </dl>
    </section>
  )
}

export function Rivals({ rivals }: { rivals: Rival[] }) {
  return (
    <section className={s.section} aria-labelledby="rider-rivals">
      <SectionTitle id="rider-rivals">Head to head</SectionTitle>
      <dl className={s.table}>
        {rivals.map((rival) => (
          <div key={rival._id} className={s.row}>
            <dt>
              <Link className={s.link} href={`/players/${rival.slug ?? rival._id}`} prefetch={false}>
                {rival.name}
              </Link>
            </dt>
            <dd>
              <Ticks
                className={s.ticks}
                heats={Array.from({ length: rival.wins + rival.losses }, (_, i) => ({ won: i < rival.wins }))}
              />
              <span className={s.number}>
                <Tally wins={rival.wins} losses={rival.losses} />
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
