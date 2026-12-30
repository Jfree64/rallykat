'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import Fit from '../components/acid/Fit'
import Liquid from '../components/acid/Liquid'
import { isSupabaseConfigured } from '../lib/supabase/config'
import InfoLabel from './InfoLabel'
import { countdownParts, pickNextRace, type Race } from './races'
import RaceName from './RaceName'
import useNow from './useNow'
import s from './Hero.module.css'

interface Props {
  /** Homepage title from Sanity. Stands in for "Next race TBA" when nothing is scheduled. */
  headline: string | null
  info: string
  /** Upcoming (or live) races, sorted by start time. */
  races: Race[]
  /** Races with a course vote on, by id, and when it closes. Null means there's no set time. */
  votes: Record<string, number | null>
  /** Server render time. Used until the client clock takes over so hydration matches. */
  renderedAt: number
  /** The background video. */
  screen: ReactNode
}

const UNITS = ['Days', 'Hours', 'Mins', 'Secs']

function BigCountdown({ target, now }: { target: number; now: number | null }) {
  const parts = now === null ? null : countdownParts(target - now)

  return (
    <div className={s.countdown} role="timer">
      <span className={s.srOnly}>Starts in </span>
      {UNITS.map((unit, i) => (
        <span key={unit} className={s.unit}>
          <span className={s.digits}>
            {/* One cell per digit: Nord's numbers aren't all the same width. */}
            {Array.from(parts ? parts[i] : '00').map((digit, j) => (
              <span key={j} className={parts ? s.digit : `${s.digit} ${s.pending}`}>
                {digit}
              </span>
            ))}
          </span>
          <span className={s.unitLabel}> {unit}</span>
        </span>
      ))}
    </div>
  )
}

export default function Hero({ headline, info, races, votes, renderedAt, screen }: Props) {
  const now = useNow()
  // The static HTML can be older than the visit, so re-pick once the real clock is known.
  const at = now ?? renderedAt
  const next = pickNextRace(races, at)
  const live = next?.startsAt != null && at >= next.startsAt
  const closesAt = next ? votes[next.id] : undefined
  const voting = isSupabaseConfigured && closesAt !== undefined && (closesAt === null || at < closesAt)

  return (
    <section className={s.hero}>
      {headline || next ? (
        <Fit as="h1" className={s.title} print wide={13} narrow={7} label={!headline && next?.masked ? 'Secret race' : undefined}>
          {headline ?? next!.name}
        </Fit>
      ) : (
        <Fit as="h1" className={s.title} print wide={13} narrow={7}>
          Next race TBA
        </Fit>
      )}

      <div className={s.stage}>
        <div className={s.screen}>
          <div className={s.video}>{screen}</div>
          {next &&
            (live ? (
              <p className={s.live}>Live now</p>
            ) : (
              <BigCountdown target={next.startsAt!} now={now} />
            ))}
        </div>
        <div className={s.column}>
          <Liquid text="RallyKat" rows={13} seed={4} />
        </div>
      </div>

      <div className={s.details}>
        <InfoLabel info={info} />
        {next && (
          <div className={s.next}>
            <h2 className={s.nextLabel}>{next.series ? `Next race, ${next.series}` : 'Next race'}</h2>
            {/* The title already says it otherwise. */}
            {headline && (
              <p className={s.nextName}>
                <RaceName race={next} />
              </p>
            )}
            <p className={s.when}>
              <time dateTime={next.dateTime ?? undefined}>{next.dateLabel}</time>
            </p>
          </div>
        )}
        {next?.href && (
          <div className={s.ctas}>
            {voting && (
              <Link href={`${next.href}#vote`} className={s.ctaPrimary}>
                Vote for the course
              </Link>
            )}
            <Link href={next.href} className={voting ? s.ctaSecondary : s.ctaPrimary}>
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
