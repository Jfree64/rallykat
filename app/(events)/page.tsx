import HeroVideo from '../components/HeroVideo'
import { getCourseShape } from '../lib/courseShape'
import { votePhase, votingClosesAt } from '../lib/courseVote.ts'
import { getEvents, getSiteSettings, isBuildPhase } from '../lib/sanity'
import { getSeriesInks } from '../lib/seriesInk'
import EventsView from './EventsView'
import Hero from './Hero'
import { LIVE_WINDOW_MS, groupBySeries, isPast } from './races'
import s from './page.module.css'

export const revalidate = 60

const DEFAULT_EVENT_INFO =
  '@ PULASKI PLAYGROUND. REG OPENS AT 8 PM. RACING BEGINS AT 9 PM. 4-16+ PLAYERS. AGES 4+.'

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
  const courses = Object.fromEntries(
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
          // Only data. Elements would be sent in pieces, and on a slow phone React can rebuild the whole
          // page if one arrives while it's hydrating the element around it.
          <EventsView
            series={groups.map((group, i) => ({
              ...group,
              ink: inkOf(group.key),
              // Past series start collapsed, except the latest when nothing is coming up.
              defaultCollapsed:
                group.races.every((race) => isPast(race, now)) && !(i === 0 && upcoming.length === 0),
            }))}
            courses={courses}
            dated={dated}
            renderedAt={now}
          />
        )}
      </section>
    </main>
  )
}
