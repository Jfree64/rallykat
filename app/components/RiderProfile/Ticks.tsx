import type { RaceHeat, RaceResult } from '../../lib/sanity'
import s from './Ticks.module.css'

/** One mark per heat: solid when they won, hollow when they lost. The numbers next to it say the same. */
export default function Ticks({ heats, className }: { heats: Pick<RaceHeat, 'won'>[]; className?: string }) {
  return (
    <span className={className ? `${s.ticks} ${className}` : s.ticks} aria-hidden="true">
      {heats.map((heat, i) => (
        <span key={i} className={heat.won ? `${s.tick} ${s.won}` : s.tick} />
      ))}
    </span>
  )
}

/** Every heat they've ridden, oldest first, with a gap between races. */
export function CareerTicks({ races }: { races: RaceResult[] }) {
  return (
    <span className={s.career}>
      {races.toReversed().map((race) => (
        <Ticks key={race._id} heats={race.heats} />
      ))}
    </span>
  )
}
