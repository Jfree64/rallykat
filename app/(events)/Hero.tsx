'use client'

import { Fragment } from 'react'
import Link from 'next/link'
import { isSupabaseConfigured } from '../lib/supabase/config'
import { countdownParts, pickNextRace, type Race } from './races'
import RaceName from './RaceName'
import useNow from './useNow'
import s from './page.module.css'

interface Props {
  headline: string | null
  info: string
  /** Upcoming (or live) races, sorted by start time. */
  races: Race[]
  /** Server render time. Used until the client clock takes over so hydration matches. */
  renderedAt: number
}

const UNITS = ['Days', 'Hours', 'Mins', 'Secs']

function BigCountdown({ target, now }: { target: number; now: number | null }) {
  const parts = now === null ? null : countdownParts(target - now)

  return (
    <div className={s.bigCountdown} role="timer">
      <span className={s.srOnly}>Starts in </span>
      {UNITS.map((unit, i) => (
        <Fragment key={unit}>
          {i > 0 && (
            <span className={s.colon} aria-hidden="true">
              :
            </span>
          )}
          <span className={s.unit}>
            <span className={parts ? s.digits : `${s.digits} ${s.pending}`}>{parts ? parts[i] : '--'}</span>
            <span className={s.unitLabel}> {unit}</span>
          </span>
        </Fragment>
      ))}
    </div>
  )
}

export default function Hero({ headline, info, races, renderedAt }: Props) {
  const now = useNow()
  // The static HTML can be older than the visit, so re-pick once the real clock is known.
  const at = now ?? renderedAt
  const next = pickNextRace(races, at)
  const live = next?.startsAt != null && at >= next.startsAt

  return (
    <section className={s.hero}>
      <div className={s.heroBody}>
        {headline ? <h1 className={s.headline}>{headline}</h1> : <h1 className={s.srOnly}>RallyKat</h1>}

        <div className={s.nextRace}>
          {next ? (
            <>
              <p className={s.eyebrow}>{next.series ? `Next race · ${next.series}` : 'Next race'}</p>
              <h2 className={s.raceTitle}>
                <RaceName race={next} />
              </h2>
              <p className={s.raceWhen}>
                <time dateTime={next.dateTime ?? undefined}>{next.dateLabel}</time>
              </p>
              {live ? (
                <p className={s.liveNow}>
                  <span className={s.liveDot} aria-hidden="true" />
                  Live now
                </p>
              ) : (
                <BigCountdown target={next.startsAt!} now={now} />
              )}
            </>
          ) : (
            <h2 className={s.raceTitle}>Next race TBA</h2>
          )}
        </div>

        <p className={s.info}>{info}</p>

        {next?.href && (
          <div className={s.ctas}>
            <Link href={next.href} className={s.ctaPrimary}>
              Race details
            </Link>
            {isSupabaseConfigured && (
              <Link href="/signup" prefetch={false} className={s.ctaSecondary}>
                Sign up
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
