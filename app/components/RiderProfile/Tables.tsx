import Link from 'next/link'
import Tally from './Tally'
import Ticks from './Ticks'
import { ordinalSuffix, type Rival, type Season } from './stats'
import page from './index.module.css'
import s from './Tables.module.css'

export function Seasons({ seasons }: { seasons: Season[] }) {
  return (
    <section className={s.section} aria-labelledby="rider-seasons">
      <h2 id="rider-seasons" className={page.sectionTitle}>
        Seasons
      </h2>
      <dl className={s.table}>
        {seasons.map((season) => (
          <div key={season.name} className={s.row}>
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
      </dl>
    </section>
  )
}

export function Rivals({ rivals }: { rivals: Rival[] }) {
  return (
    <section className={s.section} aria-labelledby="rider-rivals">
      <h2 id="rider-rivals" className={page.sectionTitle}>
        Head to head
      </h2>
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
