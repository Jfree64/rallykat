import { scoreFieldFor } from '../../../lib/raceNight/config'
import { forOrganizer, reply, sanityApi, writeToken } from '../../../lib/raceNight/server/http'

export const dynamic = 'force-dynamic'

export interface EventOption {
  id: string
  name: string
  date: string | null
  emoji: string | null
  slug: string | null
  series: string | null
  /** Heats with a winner already online. */
  decided: number
}

export interface Bootstrap {
  ok: true
  events: EventOption[]
  players: { id: string; name: string; nickname: string | null; emoji: string | null; color: string | null }[]
  /** False until the write token is set: nights can be run but not saved online. */
  canSave: boolean
  /** Series with nowhere to add season points. */
  seriesWithoutTotal: string[]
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
    "series": *[_type == "series" && !(_id in path("drafts.**")) && !(_id in path("versions.**")) && references(^._id)][0].name,
    "decided": count(heats[defined(winner)])
  },
  "players": *[_type == "player" && defined(name) && !(_id in path("drafts.**")) && !(_id in path("versions.**"))]
    | order(lower(name) asc){ "id": _id, name, nickname, emoji, color }
}`

export const GET = () =>
  forOrganizer({ needsToken: false }, async () => {
    const { events, players } = await sanityApi().query<Pick<Bootstrap, 'events' | 'players'>>(QUERY)
    const series = [...new Set(events.flatMap((e) => e.series ?? []))]
    const body: Bootstrap = {
      ok: true,
      events: events.map((e) => ({ ...e, decided: e.decided ?? 0 })),
      players,
      canSave: Boolean(writeToken()),
      seriesWithoutTotal: series.filter((name) => !scoreFieldFor(name)),
    }
    return reply(body)
  })
