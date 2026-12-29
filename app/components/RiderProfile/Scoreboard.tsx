import type { CSSProperties, ReactNode } from 'react'
import type { RaceResult } from '../../lib/sanity'
import Fit from '../acid/Fit'
import { CareerTicks } from './Ticks'
import type { Stat } from './stats'
import page from './index.module.css'
import s from './Scoreboard.module.css'

/** The headline numbers, with the one that matters most as big as it goes. */
export default function Scoreboard({ stats, races }: { stats: Stat[]; races: RaceResult[] }) {
  if (stats.length === 0) return null
  const [lead, ...rest] = stats
  const heatWins = stats.find((stat) => stat.label === 'Heat wins')
  const cells = rest.filter((stat) => stat !== heatWins)

  return (
    <section aria-label="Career stats">
      <dl className={cells.length > 0 ? s.board : `${s.board} ${s.alone}`} style={{ '--cells': cells.length } as CSSProperties}>
        <div className={s.lead}>
          {/* "Races: 1 race" and "Points: 13 pts" only need saying once. */}
          <dt className={lead.unit && lead !== heatWins ? page.srOnly : s.label}>{lead.label}</dt>
          <dd>
            {lead.note && <span className={s.label}>{lead.note}</span>}
            {lead === heatWins && <CareerTicks races={races} />}
            <Fit className={s.leadValue} wide={20} narrow={20}>
              {`${lead.value}${lead.suffix ?? ''}${lead.unit ? ` ${lead.unit}` : ''}`}
            </Fit>
          </dd>
        </div>
        {cells.map((stat, i) => (
          <Cell key={stat.label} stat={stat} className={i === 0 && cells.length % 2 ? s.odd : undefined} />
        ))}
        {heatWins && lead !== heatWins && (
          <Cell stat={heatWins} className={s.heats}>
            <CareerTicks races={races} />
          </Cell>
        )}
      </dl>
    </section>
  )
}

function Cell({ stat, className, children }: { stat: Stat; className?: string; children?: ReactNode }) {
  return (
    <div className={className ? `${s.cell} ${className}` : s.cell}>
      <dt className={s.label}>{stat.label}</dt>
      <dd>
        <span className={s.value}>
          {stat.value}
          {stat.suffix && <span className={s.suffix}>{stat.suffix}</span>}
        </span>
        {stat.note && <span className={`${s.label} ${s.note}`}>{stat.note}</span>}
        {children}
      </dd>
    </div>
  )
}
