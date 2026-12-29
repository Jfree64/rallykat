import { createClient } from 'next-sanity'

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
  email: string
  instagram: string
  color?: string | null
  mwScore: number
  efScore: number
  score: number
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

export interface SanityEventWithHeats extends SanityEvent {
  heats: SanityHeat[]
  mapUrl?: string
  mapName?: string
  length?: number
  courseType?: string
  difficulty?: string
  series?: {
    _id: string
    name: string
    startDate: string
  }
}

export interface SanityEventMapItem {
  id: string
  eventName: string
  seriesName: string | null
  date: string
  url: string
  slug?: string | null
}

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
    "mapUrl": map.asset->url,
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
    "mapUrl": map.asset->url,
    length,
    courseType,
    difficulty,
    "series": *[_type == "series" && references(^._id)][0]{
      _id,
      name,
      startDate
    },
    heats[]{
      level,
      round,
      redemption,
      players[]->{ _id, name, emoji, handle, nickname, color, score, efScore, mwScore },
      winner->{ _id, name, emoji, handle, score, efScore }
    }
  }`

  return await client.fetch(query, { slug })
}

export async function getEventMapItems(): Promise<SanityEventMapItem[]> {
  const query = `*[_type == "event" && defined(map) && defined(map.asset)]{
    "id": _id,
    "eventName": name,
    date,
    "seriesName": *[_type == "series" && references(^._id)][0].name,
    "url": map.asset->url,
    "slug": slug.current
  } | order(seriesName asc, date asc)`

  return await client.fetch(query)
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
  mwScore: number | null
  efScore: number | null
  score: number | null
}

const PLAYER_SUMMARY = `
  _id,
  name,
  nickname,
  emoji,
  handle,
  color,
  instagram,
  "slug": slug.current,
  mwScore,
  efScore,
  score
`

// Current season first, then older seasons.
export async function getPlayers(): Promise<PlayerSummary[]> {
  const query = `*[_type == "player"]{${PLAYER_SUMMARY}}
    | order(coalesce(mwScore, 0) desc, coalesce(efScore, 0) desc, coalesce(score, 0) desc, lower(name) asc)`
  return await client.fetch(query, {}, { next: { revalidate: 60 } })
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
}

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
  heats: RaceHeat[]
}

export interface PlayerRecord extends PlayerSummary {
  /** Leaderboard position, counted the way /leaderboard does (ties share a rank). */
  mwRank: number | null
  wins: number
  losses: number
  races: RaceResult[]
}

interface RawRace extends Omit<RaceResult, 'result' | 'podium' | 'heats'> {
  levels: (number | null)[] | null
  heats:
    | {
        level: number | null
        redemption: boolean | null
        winner: string
        second: string | null
        players: ({ _id: string; name: string; slug: string | null } | null)[] | null
      }[]
    | null
}

function toRaceResult({ levels, heats, ...race }: RawRace, playerId: string): RaceResult {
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

  return {
    ...race,
    result,
    podium,
    heats: sorted.map((heat) => ({
      label: hasFinal && heat.level === lastLevel ? 'Final' : `Round ${heat.level ?? '?'}`,
      redemption: Boolean(heat.redemption),
      won: heat.winner === playerId,
      winnerId: heat.winner,
      opponents: (heat.players ?? []).flatMap((p) => (p && p._id !== playerId ? [p] : [])),
    })),
  }
}

/** A player with their results. Takes a slug or, for players without one, a document `_id`. */
export async function getPlayerRecord(slugOrId: string): Promise<PlayerRecord | null> {
  const player = await client.fetch<Omit<PlayerRecord, 'wins' | 'losses' | 'races'> | null>(
    `*[_type == "player" && (slug.current == $key || _id == $key)][0]{
      ${PLAYER_SUMMARY},
      "mwRank": select(mwScore > 0 => count(array::unique(*[_type == "player" && mwScore > ^.mwScore].mwScore)) + 1)
    }`,
    { key: slugOrId },
    { next: { revalidate: 60 } },
  )
  if (!player) return null

  // Only decided heats: brackets are filled in before race day, and upcoming
  // race names are kept hidden on the homepage.
  const raw = await client.fetch<RawRace[]>(
    `*[_type == "event" && references($id)] | order(date desc){
      _id,
      name,
      emoji,
      date,
      "slug": slug.current,
      "series": *[_type == "series" && references(^._id)][0].name,
      "levels": heats[].level,
      "heats": heats[$id in players[]._ref && defined(winner)]{
        level,
        redemption,
        "winner": winner._ref,
        "second": second._ref,
        "players": players[]->{ _id, "name": coalesce(nickname, name), "slug": slug.current }
      }
    }`,
    { id: player._id },
    { next: { revalidate: 60 } },
  )
  const races = raw.map((race) => toRaceResult(race, player._id)).filter((race) => race.heats.length > 0)
  const heats = races.flatMap((race) => race.heats)
  const wins = heats.filter((heat) => heat.won).length

  return { ...player, races, wins, losses: heats.length - wins }
}
