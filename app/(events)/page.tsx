import Image from 'next/image'
import Link from 'next/link'
import type { CSSProperties } from 'react'
import CourseMark from '../components/acid/CourseMark'
import Fit from '../components/acid/Fit'
import LiquidPattern from '../components/acid/LiquidPattern'
import HeroVideo from '../components/HeroVideo'
import { getCourseShape, type CourseShape } from '../lib/courseShape'
import { votePhase, votingClosesAt } from '../lib/courseVote.ts'
import { getEvents, getSiteSettings, isBuildPhase } from '../lib/sanity'
import { getSeriesInks } from '../lib/seriesInk'
import Calendar from './Calendar'
import Countdown from './Countdown'
import EventsView from './EventsView'
import Hero from './Hero'
import RaceName from './RaceName'
import SeriesGroup from './SeriesGroup'
import { LIVE_WINDOW_MS, groupBySeries, isPast, type Race } from './races'
import s from './page.module.css'

export const revalidate = 60

const DEFAULT_EVENT_INFO =
  '@ PULASKI PLAYGROUND. REG OPENS AT 8 PM. RACING BEGINS AT 9 PM. 4-16 PLAYERS. AGES 4+.'

const COLUMNS = { min: 4, max: 7 }

function RaceCard({ race, course, now }: { race: Race; course: CourseShape | null; now: number }) {
  const content = (
    <>
      <span className={s.poster}>
        {race.flyer ? (
          <Image
            src={race.flyer.url}
            alt=""
            fill
            sizes="(min-width: 1000px) 25vw, (min-width: 640px) 33vw, 50vw"
          />
        ) : (
          <span className={s.drawn} aria-hidden="true">
            {course && !race.masked ? (
              <CourseMark course={course} seed={race.id} />
            ) : (
              <LiquidPattern seed={race.id} className={s.pattern} />
            )}
            <span className={s.drawnName}>
              <Fit wide={5.6} narrow={5.6}>
                {race.masked ? '?' : race.name.replace(/^-/, '')}
              </Fit>
            </span>
          </span>
        )}
      </span>
      <span className={s.caption}>
        <span className={s.raceDate}>
          {race.dateTime ? <time dateTime={race.dateTime}>{race.dateLabel}</time> : race.dateLabel}
        </span>
        <span className={s.raceName}>
          <RaceName race={race} showEmoji={!race.flyer} />
        </span>
        {race.startsAt !== null && !isPast(race, now) && (
          <span className={s.raceTime}>
            <Countdown target={race.startsAt} />
          </span>
        )}
      </span>
    </>
  )

  return (
    <li>
      {race.href ? (
        // No prefetch: dozens of cards shouldn't compete with the hero for bandwidth.
        <Link href={race.href} prefetch={false} className={s.race}>
          {content}
        </Link>
      ) : (
        <div className={s.race}>{content}</div>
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
  const inkOf = getSeriesInks(events ?? [])
  const dated = groups
    .flatMap((group) => group.races)
    .filter((race) => race.startsAt !== null)
    .sort((a, b) => a.startsAt! - b.startsAt!)
  const upcoming = dated.filter((race) => race.startsAt! + LIVE_WINDOW_MS > now)

  const votes = Object.fromEntries(
    (events ?? []).filter((event) => votePhase(event, now) === 'open').map((event) => [event._id, votingClosesAt(event)]),
  )

  // Races without a flyer show their course instead.
  const mapUrls = new Map((events ?? []).map((event) => [event._id, event.mapUrl]))
  const courses = new Map(
    await Promise.all(
      groups
        .flatMap((group) => group.races)
        .filter((race) => !race.flyer && !race.masked)
        .map(async (race) => [race.id, await getCourseShape(mapUrls.get(race.id))] as const),
    ),
  )

  return (
    <main className={s.home} data-ink="orange">
      <Hero
        headline={settings?.heroHeadline?.trim() || null}
        info={settings?.eventInfo?.trim() || DEFAULT_EVENT_INFO}
        races={upcoming}
        votes={votes}
        renderedAt={now}
        screen={
          <HeroVideo
            video={settings?.heroVideo}
            poster={settings?.heroPoster}
            effect={settings?.screenEffect}
            intensity={settings?.effectIntensity}
            dim={settings?.videoDim}
          />
        }
      />

      <section id="events" className={s.events} aria-labelledby="events-title">
        <h2 id="events-title" className={s.srOnly}>
          Events
        </h2>

        {events === null ? (
          <p className={s.notice}>Unable to load events. Try again later.</p>
        ) : groups.length === 0 ? (
          <p className={s.notice}>No events yet.</p>
        ) : (
          <EventsView
            list={groups.map((group, i) => {
              const columns = Math.min(COLUMNS.max, Math.max(COLUMNS.min, group.races.length))
              const spare = columns - group.races.length
              return (
                <SeriesGroup
                  key={group.key}
                  name={group.name}
                  ink={inkOf(group.key)}
                  races={group.races}
                  // Past series start collapsed, except the latest when nothing is coming up.
                  defaultCollapsed={
                    group.races.every((race) => isPast(race, now)) && !(i === 0 && upcoming.length === 0)
                  }
                >
                  <ul className={s.races} style={{ '--columns': columns } as CSSProperties} role="list">
                    {group.races.map((race) => (
                      <RaceCard key={race.id} race={race} course={courses.get(race.id) ?? null} now={now} />
                    ))}
                    {spare > 0 && (
                      <li
                        className={group.races.length % 2 ? `${s.spare} ${s.odd}` : s.spare}
                        style={{ '--spare': spare } as CSSProperties}
                        aria-hidden="true"
                      >
                        <LiquidPattern
                          seed={group.key}
                          width={300 * spare}
                          height={400}
                          stripes={8 + spare * 2}
                          className={s.pattern}
                        />
                      </li>
                    )}
                  </ul>
                </SeriesGroup>
              )
            })}
            calendar={dated.length > 0 ? <Calendar races={dated} renderedAt={now} /> : null}
          />
        )}
      </section>
    </main>
  )
}
