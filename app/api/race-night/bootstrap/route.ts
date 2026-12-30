import { hasTypedTotals } from '../../../lib/points/standings.ts'
import { resolveRules } from '../../../lib/points/scoring.ts'
import type { PointsRules, SeriesRules, StandingsSeries } from '../../../lib/points/types.ts'
import { forOrganizer, reply, sanityApi, writeToken } from '../../../lib/raceNight/server/http'

export const dynamic = 'force-dynamic'

export interface EventOption {
  id: string
  name: string
  date: string | null
  emoji: string | null
  slug: string | null
  series: string | null
  /** The series' totals were typed in by hand, so its races don't get results. */
  typedTotals: boolean
  rules: PointsRules
  /** Heats with a winner already online. */
  decided: number
}

export interface Bootstrap {
  ok: true
  events: EventOption[]
  players: { id: string; name: string; nickname: string | null; emoji: string | null; color: string | null }[]
  /** False until the write token is set: nights can be run but not saved online. */
  canSave: boolean
}

type RawEvent = Omit<EventOption, 'series' | 'typedTotals' | 'rules'> & {
  series: (Pick<StandingsSeries, 'name' | 'carriedFrom'> & { pointsRules: SeriesRules | null }) | null
}

// Everything needed to pick an event and register riders, in one request so it
// can be kept on the phone. Unlike the public site it includes upcoming race
// names, so it's for organizers only. Players are named fields, never emails.
const QUERY = `{
  "events": *[_type == "event" && !(_id in path("drafts.**")) && !(_id in path("versions.**"))] | order(date desc){
    "id": _id,
    "name": coalesce(name, "Untitled event"),
    date,
    emoji,
    "slug": slug.current,
    "series": *[_type == "series" && !(_id in path("drafts.**")) && !(_id in path("versions.**")) && references(^._id)][0]{ name, carriedFrom, pointsRules },
    "decided": count(heats[defined(winner)])
  },
  "players": *[_type == "player" && defined(name) && !(_id in path("drafts.**")) && !(_id in path("versions.**"))]
    | order(lower(name) asc){ "id": _id, name, nickname, emoji, color }
}`

export const GET = () =>
  forOrganizer({ needsToken: false }, async () => {
    const { events, players } = await sanityApi().query<{ events: RawEvent[]; players: Bootstrap['players'] }>(QUERY)
    const body: Bootstrap = {
      ok: true,
      events: events.map(({ series, ...event }) => ({
        ...event,
        series: series?.name ?? null,
        typedTotals: hasTypedTotals(series),
        rules: resolveRules(series?.pointsRules),
        decided: event.decided ?? 0,
      })),
      players,
      canSave: Boolean(writeToken()),
    }
    return reply(body)
  })
