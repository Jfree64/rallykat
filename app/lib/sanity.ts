import { createClient } from 'next-sanity'
import { cache } from 'react'
import { eventStartsAt, isMoreThanWeekAway } from '../(events)/races'
import { buildStandings, comparePlayers, getSeasonPoints, hasTypedTotals } from './points/standings.ts'
import type { LegacyField, LegacyPlayer, RiderResult, SeasonPoints, Standings, StandingsSeries } from './points/types.ts'

export const client = createClient({
  projectId: process.env.NEXT_PUBLIC_SANITY_ID,
  dataset: process.env.NEXT_PUBLIC_SANITY_DATASET,
  apiVersion: '2023-05-03',
  useCdn: true,
  perspective: 'published'
})

export interface SanityFlyer {
  url: string
  width: number
  height: number
}

export interface SanityEvent {
  _id: string
  name: string
  date: string
  emoji: string
  slug: {
    current: string
  }
  flyer?: SanityFlyer | null
  mapUrl?: string | null
  hasCourse?: boolean
  optionCount?: number | null
  votingCloses?: string | null
  series?: {
    _id: string
    name: string
    startDate: string
  }
}

export interface SanityPlayerRef {
  _id: string
  name: string
  emoji: string
  handle: string,
  nickname: string
  instagram: string
  color?: string | null
  wins: number
  losses: number
  appearances: number
  slug: {
    current: string
  }
}

export interface SanityHeat {
  _key?: string
  level: number
  round: number
  redemption: boolean
  players: SanityPlayerRef[]
  winner?: SanityPlayerRef | null
}

/** A course riders can vote for. */
export interface CourseOption {
  _id: string
  name: string
  mapUrl: string | null
  courseType: string | null
  difficulty: string | null
}

export interface SanityEventWithHeats extends SanityEvent {
  heats: SanityHeat[]
  /** These two are null for older races, which have a copy of their course instead of a shared one. */
  courseId?: string | null
  courseName?: string | null
  length?: number | null
  courseType?: string | null
  difficulty?: string | null
  courseOptions?: CourseOption[] | null
  series?: {
    _id: string
    name: string
    startDate: string
  }
}

/** An older race with its own copy of a course. */
export interface SanityEventMapItem {
  id: string
  eventName: string
  seriesName: string | null
  date: string | null
  url: string
  courseType: string | null
  difficulty: string | null
  feature: string | null
}

/** A course any race can use. */
export interface SanityCourse {
  id: string
  name: string
  url: string
  courseType: string | null
  difficulty: string | null
  /** What stands out about it, such as a jump. */
  feature: string | null
  /** Names of the races that use it or put it up for a vote, newest first. */
  races: string[]
  /** The newest race that uses it. */
  raceId: string | null
  /** No race with it has been announced yet. */
  isSecret: boolean
}

// A race points at a shared course. Older ones have a copy of their own instead, which is ignored
// once they point at one.
const COURSE = `
  "mapUrl": select(defined(course) => course->map.asset->url, map.asset->url),
  "hasCourse": defined(course) || defined(map.asset),
  "optionCount": count(courseOptions),
  votingCloses
`

const COURSE_OPTION = `_id, name, "mapUrl": map.asset->url, courseType, difficulty`

export async function getEvents(): Promise<SanityEvent[]> {
  const query = `*[_type == "event"] | order(date asc) {
    _id,
    name,
    date,
    emoji,
    slug,
    "flyer": flyer.asset->{
      url,
      "width": metadata.dimensions.width,
      "height": metadata.dimensions.height
    },
    ${COURSE},
    "series": *[_type == "series" && references(^._id)][0] {
      _id,
      name,
      startDate
    }
  }`

  return await client.fetch(query)
}

export async function getEventBySlugWithHeats(slug: string): Promise<SanityEventWithHeats | null> {
  const query = `*[_type == "event" && slug.current == $slug][0]{
    _id,
    name,
    date,
    emoji,
    slug,
    ${COURSE},
    "courseId": course._ref,
    "courseName": course->name,
    "length": select(!defined(course) => length),
    "courseType": select(defined(course) => course->courseType, courseType),
    "difficulty": select(defined(course) => course->difficulty, difficulty),
    "courseOptions": courseOptions[]->{ ${COURSE_OPTION} },
    "series": *[_type == "series" && references(^._id)][0]{
      _id,
      name,
      startDate
    },
    heats[]{
      level,
      round,
      redemption,
      players[]->{ _id, name, emoji, handle, nickname, color },
      winner->{ _id, name, emoji, handle }
    }
  }`

  return await client.fetch(query, { slug })
}

// The next two are for organizers, who look right after saving. The CDN can still have the old list.
const freshClient = client.withConfig({ useCdn: false })

/** Older races that haven't been moved to a shared course. */
export async function getEventMapItems(): Promise<SanityEventMapItem[]> {
  const query = `*[_type == "event" && defined(map.asset) && !defined(course)]{
    "id": _id,
    "eventName": name,
    date,
    "seriesName": *[_type == "series" && references(^._id)][0].name,
    "url": map.asset->url,
    courseType,
    difficulty,
    feature
  } | order(seriesName asc, date asc)`

  return await freshClient.fetch(query, {}, { cache: 'no-store' })
}

export async function getCourses(): Promise<SanityCourse[]> {
  const query = `*[_type == "course" && defined(map.asset)]{
    "id": _id,
    name,
    "url": map.asset->url,
    courseType,
    difficulty,
    feature,
    "races": *[_type == "event" && references(^._id)] | order(date desc){ name, date },
    "raceId": *[_type == "event" && course._ref == ^._id] | order(date desc)[0]._id
  }`

  const courses = await freshClient.fetch<
    (Omit<SanityCourse, 'races' | 'isSecret'> & { races: { name: string | null; date: string | null }[] })[]
  >(query, {}, { cache: 'no-store' })
  return courses.map(({ races, ...course }) => ({
    ...course,
    races: races.map(({ name }) => name || 'Untitled'),
    // Once a race has shown it, using it again doesn't make it a secret.
    isSecret: races.every(({ date }) => isHidden(date)),
  }))
}

export interface PlayerSummary {
  _id: string
  name: string
  nickname: string | null
  emoji: string | null
  handle: string | null
  color: string | null
  instagram: string | null
  slug: string | null
}

const PLAYER_SUMMARY = `
  _id,
  name,
  nickname,
  emoji,
  handle,
  color,
  instagram,
  "slug": slug.current
`

/**
 * Points for every season and all-time, added up from race results. Seasons that haven't been
 * carried over to a series yet still come from the old fields on `player`.
 */
export const getStandings = cache(async (): Promise<Standings> => {
  const query = `{
    "series": *[_type == "series"]{
      _id,
      name,
      startDate,
      "slug": slug.current,
      carriedFrom,
      "carriedOver": carriedOver[]{ "playerId": player._ref, points },
      "races": events[]->{
        _id,
        date,
        "results": results[]{ "playerId": player._ref, points, bonusPoints }
      }
    },
    "players": *[_type == "player"]{ _id, mwScore, efScore, score }
  }`
  const { series, players } = await client.fetch<{ series: StandingsSeries[]; players: LegacyPlayer[] }>(
    query,
    {},
    { next: { revalidate: 60 } },
  )
  return buildStandings(series, players)
})

// Current season first, then older seasons.
export async function getPlayers(): Promise<PlayerSummary[]> {
  const [players, standings] = await Promise.all([
    client.fetch<PlayerSummary[]>(`*[_type == "player"]{${PLAYER_SUMMARY}}`, {}, { next: { revalidate: 60 } }),
    getStandings(),
  ])
  return players.sort(comparePlayers(standings))
}

// `next build` sets NEXT_PHASE. Fetch errors are swallowed only then, so a Sanity outage can't
// fail a deploy; at runtime they're rethrown so ISR keeps the last good page instead of caching
// a fallback.
export const isBuildPhase = () => process.env.NEXT_PHASE === 'phase-production-build'

export type ScreenEffect = 'crt' | 'vhs' | 'lcd' | 'none'

export interface SiteSettings {
  heroVideo: { url: string; mimeType: string | null; size: number | null } | null
  heroPoster: { url: string; lqip: string | null } | null
  screenEffect: ScreenEffect | null
  /** 0–100 */
  effectIntensity: number | null
  /** 0–90, percent black laid over the video for legibility */
  videoDim: number | null
  heroHeadline: string | null
  eventInfo: string | null
}

// Singleton document edited under "Site Settings" in the studio.
export async function getSiteSettings(): Promise<SiteSettings | null> {
  const query = `*[_type == "siteSettings" && _id == "siteSettings"][0]{
    "heroVideo": heroVideo.asset->{ url, mimeType, size },
    "heroPoster": heroPoster.asset->{ url, "lqip": metadata.lqip },
    screenEffect,
    effectIntensity,
    videoDim,
    heroHeadline,
    eventInfo
  }`
  try {
    return await client.fetch(query, {}, { next: { revalidate: 60, tags: ['siteSettings'] } })
  } catch (error) {
    if (!isBuildPhase()) throw error
    console.error('Error fetching site settings:', error)
    return null
  }
}

export interface RaceHeat {
  /** "Final", or "Round 2" */
  label: string
  redemption: boolean
  won: boolean
  winnerId: string
  opponents: { _id: string; name: string; slug: string | null }[]
  /** This rider's times in ms, from the race night app. Heats typed in by hand don't have any. */
  laps: number[]
  /** Over the full distance. Null if they didn't finish. */
  totalMs: number | null
}

/** What a race was worth, once its results are in. */
export type RacePoints = Pick<RiderResult, 'points' | 'bonusPoints' | 'bonusReason'>

export interface RaceResult {
  _id: string
  name: string
  emoji: string | null
  date: string | null
  slug: string | null
  series: string | null
  /** Finishing place, or how far they got. Null when the event had no final. */
  result: string | null
  /** Finished in the top three. */
  podium: boolean
  /** Null for races from before points were kept per race. */
  points: RacePoints | null
  heats: RaceHeat[]
}

export interface PlayerRecord extends PlayerSummary {
  /** Seasons they have points in, newest first. Ranks are the ones on /leaderboard. */
  seasons: SeasonPoints[]
  /** Every season added up. Null until there's more to it than the old fields. */
  careerPoints: number | null
  wins: number
  losses: number
  races: RaceResult[]
}

interface RawRace extends Omit<RaceResult, 'series' | 'result' | 'podium' | 'points' | 'heats'> {
  series: { name: string | null; carriedFrom: LegacyField | null } | null
  row: Partial<RiderResult> | null
  levels: (number | null)[] | null
  heats:
    | {
        level: number | null
        redemption: boolean | null
        winner: string
        second: string | null
        players: ({ _id: string; name: string; slug: string | null } | null)[] | null
        time: { totalMs: number | null; lapsMs: (number | null)[] | null } | null
      }[]
    | null
}

const PLACES = { 1: '1st', 2: '2nd', 3: '3rd' }

function toRaceResult({ levels, heats, row, series, ...race }: RawRace, playerId: string): RaceResult {
  const allLevels = (levels ?? []).filter((l): l is number => typeof l === 'number')
  const lastLevel = Math.max(...allLevels)
  // Some events only have first-round heats entered, so the last level isn't always a final.
  const hasFinal = new Set(allLevels).size > 1 && allLevels.filter((l) => l === lastLevel).length === 1

  const sorted = [...(heats ?? [])].sort((a, b) => (a.level ?? 0) - (b.level ?? 0))
  const last = sorted.at(-1)

  let result: string | null = null
  let podium = false
  if (hasFinal && last?.level === lastLevel) {
    const riders = last.players?.length ?? 0
    // Everyone in a final of three made the podium, even if second place wasn't recorded.
    podium = riders <= 3 || last.winner === playerId || last.second === playerId
    if (last.winner === playerId) result = '1st'
    else if (last.second === playerId || riders === 2) result = '2nd'
    else if (last.second && riders === 3) result = '3rd'
    else result = 'Finalist'
  } else if (hasFinal && last?.level) {
    result = `Round ${last.level}`
  }
  // The results are what the organizer signed off on, so they win over the heats.
  if (row?.place && PLACES[row.place]) {
    result = PLACES[row.place]
    podium = true
  }

  return {
    ...race,
    series: series?.name ?? null,
    result,
    podium,
    // A season with typed totals has this race in there already.
    points:
      row && !hasTypedTotals(series)
        ? { points: row.points ?? 0, bonusPoints: row.bonusPoints ?? 0, bonusReason: row.bonusReason || null }
        : null,
    heats: sorted.map((heat) => ({
      label: hasFinal && heat.level === lastLevel ? 'Final' : `Round ${heat.level ?? '?'}`,
      redemption: Boolean(heat.redemption),
      won: heat.winner === playerId,
      winnerId: heat.winner,
      opponents: (heat.players ?? []).flatMap((p) => (p && p._id !== playerId ? [p] : [])),
      laps: (heat.time?.lapsMs ?? []).filter((ms): ms is number => typeof ms === 'number' && ms > 0),
      totalMs: heat.time?.totalMs ?? null,
    })),
  }
}

const isHidden = (date: string | null) => {
  const startsAt = eventStartsAt(date ?? undefined)
  return startsAt !== null && isMoreThanWeekAway(startsAt, Date.now())
}

/** A player with their results. Takes a slug or, for players without one, a document `_id`. */
export async function getPlayerRecord(slugOrId: string): Promise<PlayerRecord | null> {
  const [player, standings] = await Promise.all([
    client.fetch<PlayerSummary | null>(
      `*[_type == "player" && (slug.current == $key || _id == $key)][0]{${PLAYER_SUMMARY}}`,
      { key: slugOrId },
      { next: { revalidate: 60 } },
    ),
    getStandings(),
  ])
  if (!player) return null

  // Only decided heats and confirmed results: brackets are filled in before race day, and
  // upcoming race names are kept hidden on the homepage.
  const raw = await client.fetch<RawRace[]>(
    `*[_type == "event" && references($id)] | order(date desc){
      _id,
      name,
      emoji,
      date,
      "slug": slug.current,
      "series": *[_type == "series" && references(^._id)][0]{ name, carriedFrom },
      "row": results[player._ref == $id][0]{ points, place, bonusPoints, bonusReason },
      "levels": heats[].level,
      "heats": heats[$id in players[]._ref && defined(winner)]{
        level,
        redemption,
        "winner": winner._ref,
        "second": second._ref,
        "players": players[]->{ _id, "name": coalesce(nickname, name), "slug": slug.current },
        "time": times[player._ref == $id][0]{ totalMs, lapsMs }
      }
    }`,
    { id: player._id },
    { next: { revalidate: 60 } },
  )
  const races = raw
    .map((race) => toRaceResult(race, player._id))
    .filter((race) => race.heats.length > 0 || (race.points && !isHidden(race.date)))
  const heats = races.flatMap((race) => race.heats)
  const wins = heats.filter((heat) => heat.won).length

  return {
    ...player,
    seasons: getSeasonPoints(standings, player._id),
    careerPoints: standings.legacyOnly
      ? null
      : (standings.career.find((rider) => rider.playerId === player._id)?.points ?? 0),
    races,
    wins,
    losses: heats.length - wins,
  }
}
