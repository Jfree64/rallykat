import Fit from '../components/acid/Fit'
import { parseEventInfo } from './eventInfo'
import s from './Hero.module.css'

/** The event info, laid out like the rating box on a movie poster. */
export default function InfoLabel({ info }: { info: string }) {
  const { venue, times, ages, other } = parseEventInfo(info)
  const known = venue || times.length > 0 || ages

  // Written some other way: just print it.
  if (!known) return <p className={s.plainInfo}>{info}</p>

  return (
    <div className={s.label}>
      {ages && (
        <p className={s.rating}>
          <span>Ages</span> {ages}
        </p>
      )}
      <div className={s.labelRows}>
        {venue && <p className={s.venue}>{venue}</p>}
        {other.length > 0 && <p>{other.join(', ')}</p>}
      </div>
      {times.length > 0 && (
        <dl className={s.times}>
          {times.map((time) => (
            <div key={time.label}>
              <dt>{time.label}</dt>
              <dd>
                <Fit wide={20} narrow={20}>
                  {time.value}
                </Fit>
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}
