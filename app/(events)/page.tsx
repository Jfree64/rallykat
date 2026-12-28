import Link from 'next/link'
import HeroVideo from '../components/HeroVideo'
import { getEvents, getSiteSettings, isBuildPhase } from '../lib/sanity'
import Countdown from './Countdown'
import Hero from './Hero'
import RaceName from './RaceName'
import SeriesGroup from './SeriesGroup'
import {
  COUNTDOWN_PLACEHOLDER,
  LIVE_WINDOW_MS,
  formatCountdown,
  groupBySeries,
  isPast,
  type Race,
} from './races'
import s from './page.module.css'

export const revalidate = 60

const DEFAULT_EVENT_INFO =
  '@ WILLOUGHBY PLAYGROUND. REG BEGINS AT 8 PM. RACING AT 9 PM. 4-16 PLAYERS. AGES 4+.'

function RaceRow({ race, now }: { race: Race; now: number }) {
  const past = isPast(race, now)
  const content = (
    <>
      <span className={s.raceName}>
        <RaceName race={race} />
      </span>
      <span className={s.raceDate}>
        {race.dateTime ? <time dateTime={race.dateTime}>{race.dateLabel}</time> : race.dateLabel}
      </span>
      <span className={s.raceTime}>
        {race.startsAt === null ? (
          COUNTDOWN_PLACEHOLDER
        ) : past ? (
          formatCountdown(0)
        ) : (
          <Countdown target={race.startsAt} />
        )}
      </span>
    </>
  )
  const className = past ? `${s.race} ${s.racePast}` : s.race

  return (
    <li>
      {race.href ? (
        // No prefetch: dozens of rows shouldn't compete with the hero for bandwidth.
        <Link href={race.href} prefetch={false} className={className}>
          {content}
        </Link>
      ) : (
        <div className={className}>{content}</div>
      )}
    </li>
  )
}

export default async function Home() {
  const [events, settings] = await Promise.all([
    getEvents().catch((error) => {
      if (!isBuildPhase()) throw error
      console.error('Error fetching events:', error)
      return null
    }),
    getSiteSettings(),
  ])

  // Time-dependent decisions (masking, collapse state) use the render time; client
  // islands switch to the live clock after hydration.
  const now = Date.now()
  const groups = groupBySeries(events ?? [], now)
  const upcoming = groups
    .flatMap((group) => group.races)
    .filter((race) => race.startsAt !== null && race.startsAt + LIVE_WINDOW_MS > now)
    .sort((a, b) => a.startsAt! - b.startsAt!)

  return (
    <>
      <HeroVideo
        video={settings?.heroVideo}
        poster={settings?.heroPoster}
        effect={settings?.screenEffect}
        intensity={settings?.effectIntensity}
        dim={settings?.videoDim}
      />

      <main className={s.home}>
        <Hero
          headline={settings?.heroHeadline?.trim() || null}
          info={settings?.eventInfo?.trim() || DEFAULT_EVENT_INFO}
          races={upcoming}
          renderedAt={now}
        />

        <section id="events" className={s.events} aria-labelledby="events-title">
          <div className={s.panel}>
            <h2 id="events-title" className={s.srOnly}>
              Events
            </h2>

            {events === null ? (
              <p className={s.notice}>Unable to load events. Try again later.</p>
            ) : groups.length === 0 ? (
              <p className={s.notice}>No events yet.</p>
            ) : (
              groups.map((group) => (
                <SeriesGroup
                  key={group.key}
                  name={group.name}
                  defaultCollapsed={group.races.every((race) => isPast(race, now))}
                >
                  <ul className={s.races} role="list">
                    {group.races.map((race) => (
                      <RaceRow key={race.id} race={race} now={now} />
                    ))}
                  </ul>
                </SeriesGroup>
              ))
            )}
          </div>
        </section>
      </main>
    </>
  )
}
