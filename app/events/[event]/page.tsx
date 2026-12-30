import { cache } from 'react'
import type { Metadata } from 'next'
import { unstable_cache } from 'next/cache'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import { LIVE_WINDOW_MS, eventStartsAt, isMoreThanWeekAway } from '../../(events)/races'
import CourseMark from '../../components/acid/CourseMark'
import Fit from '../../components/acid/Fit'
import Liquid from '../../components/acid/Liquid'
import Bracket from '../../components/Bracket'
import { hasBracket } from '../../components/Bracket/geometry'
import EventCourseMap from '../../components/CourseMap/EventCourseMap'
import LiveRace from '../../components/LiveRace'
import { getCourseShape } from '../../lib/courseShape'
import { buildStandings, getSeasonPoints } from '../../lib/points/standings.ts'
import { getRiders, type Rider } from '../../lib/riders'
import { client, getEventBySlugWithHeats, getEvents, getStandings, type SanityEvent } from '../../lib/sanity'
import { getSeriesInks } from '../../lib/seriesInk'
import { calculateDistanceFeet, parseGPX } from '../../utils/gpxParser'
import { formatDate } from '../../../cms/utils/formatDate'
import CourseLabel from './CourseLabel'
import s from './page.module.css'

async function getComputedLengthFeet(mapUrl?: string | null): Promise<number | null> {
  if (!mapUrl) return null
  try {
    const res = await fetch(mapUrl, { next: { revalidate: 3600 } })
    if (!res.ok) return null
    const text = await res.text()
    const points = parseGPX(text)
    if (points.length < 2) return null
    return Math.round(calculateDistanceFeet(points))
  } catch {
    return null
  }
}

// The bracket is always live, but profiles can be a minute old.
const getCachedRiders = unstable_cache(getRiders, ['event-riders'], { revalidate: 60 })
const RIDERS_TIMEOUT_MS = 2000

// By Sanity player id. If profiles are slow or down, the bracket falls back to what's in Sanity.
async function getRidersByPlayer(): Promise<Record<string, Rider>> {
  try {
    const riders = await Promise.race([
      getCachedRiders(),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Timed out')), RIDERS_TIMEOUT_MS)),
    ])
    return Object.fromEntries(riders.flatMap((rider) => (rider.playerId ? [[rider.playerId, rider]] : [])))
  } catch (error) {
    console.error('Error loading riders for the bracket:', error)
    return {}
  }
}

// For the flyer and the series' ink. The page works without them.
const getCachedEvents = unstable_cache(getEvents, ['event-list'], { revalidate: 60 })
async function getAllEvents(): Promise<SanityEvent[]> {
  try {
    return await getCachedEvents()
  } catch (error) {
    console.error('Error loading events for the race page:', error)
    return []
  }
}

// Shared by the page and its title.
const getEvent = cache(getEventBySlugWithHeats)

/** Who came second, by heat. getEventBySlugWithHeats leaves it out. */
async function getSecondPlaces(slug: string): Promise<Map<string, string>> {
  try {
    const heats = await client.fetch<{ level: number; round: number; second: string }[] | null>(
      `*[_type == "event" && slug.current == $slug][0].heats[defined(second)]{ level, round, "second": second._ref }`,
      { slug },
    )
    return new Map((heats ?? []).map((heat) => [`${heat.level}-${heat.round}`, heat.second]))
  } catch (error) {
    console.error('Error loading second places:', error)
    return new Map()
  }
}

type Params = { params: Promise<{ event: string }> }

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const event = await getEvent((await params).event)
  return event?.name ? { title: event.name } : {}
}

/** Graph paper. Taller than it needs to be: the sheet cuts it off. */
function Graph({ columns, className }: { columns: number; className: string }) {
  const rows = 40
  const lines = [
    ...Array.from({ length: columns + 1 }, (_, i) => `M${i} 0V${rows}`),
    ...Array.from({ length: rows + 1 }, (_, i) => `M0 ${i}H${columns}`),
  ]
  return (
    <svg className={`${s.graph} ${className}`} viewBox={`0 0 ${columns} ${rows}`} aria-hidden="true" focusable="false">
      <path d={lines.join('')} />
    </svg>
  )
}

const EventPage = async ({ params }: Params) => {
  const { event: eventSlug } = await params
  const [eventData, allRiders, events, seconds, standings] = await Promise.all([
    getEvent(eventSlug),
    getRidersByPlayer(),
    getAllEvents(),
    getSecondPlaces(eventSlug),
    getStandings().catch((error) => {
      console.error('Error loading standings for the bracket:', error)
      return buildStandings([])
    }),
  ])

  if (!eventData) notFound()

  const [computedLengthFeet, course] = await Promise.all([
    getComputedLengthFeet(eventData.mapUrl),
    getCourseShape(eventData.mapUrl),
  ])
  const length = computedLengthFeet ?? eventData.length ?? null

  const startsAt = eventStartsAt(eventData.date)
  // Or being raced right now.
  const upcoming = startsAt !== null && startsAt + LIVE_WINDOW_MS > Date.now()
  // Flyers stay hidden until a week before the race, like on the homepage.
  const hidden = startsAt !== null && isMoreThanWeekAway(startsAt, Date.now())
  const flyer = hidden ? null : events.find((event) => event._id === eventData._id)?.flyer

  const bracket = hasBracket(eventData.heats)
  const racing = new Set((eventData.heats ?? []).flatMap((heat) => (heat.players ?? []).map((player) => player?._id)))
  const riders = Object.fromEntries(Object.entries(allRiders).filter(([playerId]) => racing.has(playerId)))

  const seasons = Object.fromEntries([...racing].filter(Boolean).map((id) => [id, getSeasonPoints(standings, id)]))

  return (
    <main className={s.eventPage} data-ink={getSeriesInks(events)(eventData.series)}>
      <Fit as="h1" className={s.title} print wide={11} narrow={6}>
        {eventData.name || 'RallyKat'}
      </Fit>

      {/* Everything about the race, laid out to the square on one sheet of graph paper. */}
      <div className={s.paper}>
        <div className={s.sheet} data-flyer={flyer ? '' : undefined} data-map={eventData.mapUrl ? '' : undefined}>
          <Graph columns={24} className={s.wide} />
          <Graph columns={16} className={s.medium} />
          <Graph columns={8} className={s.narrow} />

          {course ? (
            <div className={s.course}>
              <CourseMark course={course} seed={eventData._id} variant="stack" />
            </div>
          ) : (
            <div className={s.liquid}>
              <Liquid text={eventData.name || 'RallyKat'} rows={7} seed={eventData.name?.length || 1} />
            </div>
          )}

          <CourseLabel
            className={s.label}
            length={length}
            type={eventData.courseType}
            difficulty={eventData.difficulty}
            series={eventData.series?.name}
            date={startsAt === null ? null : formatDate(eventData.date)}
            dateTime={eventData.date}
          />

          {flyer && (
            <div className={s.flyer}>
              <Image
                src={flyer.url}
                alt={`Flyer for ${eventData.name}`}
                fill
                priority
                sizes="(min-width: 1000px) 38vw, 75vw"
              />
            </div>
          )}

          {eventData.mapUrl && (
            <div className={s.map}>
              <EventCourseMap url={eventData.mapUrl} />
            </div>
          )}
        </div>
      </div>

      {bracket ? (
        <section aria-labelledby="bracket-title">
          <div className={s.bracketHead}>
            <h2 id="bracket-title" className={s.bracketTitle}>
              Bracket
            </h2>
            <p className={s.hint}>Pick a rider to follow their race.</p>
          </div>
          <Bracket
            heats={eventData.heats.map((heat) => ({ ...heat, second: seconds.get(`${heat.level}-${heat.round}`) }))}
            riders={riders}
            seasons={seasons}
          />
        </section>
      ) : (
        upcoming && (
          <section className={s.noBracket}>
            <h2 className={s.bracketTitle}>Bracket</h2>
            <p className={s.hint}>Not up yet.</p>
          </section>
        )
      )}

      <LiveRace event={eventData} />
    </main>
  )
}

export default EventPage
