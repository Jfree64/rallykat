import type { NextRequest } from 'next/server'
import { eventId } from '../../../lib/raceNight/schema'
import { forOrganizer, refuse, reply, sanityApi } from '../../../lib/raceNight/server/http'
import { openRace } from '../../../lib/raceNight/server/store'

export const dynamic = 'force-dynamic'

/** What's online for an event: another phone's copy, and any results typed in by hand. */
export const GET = (request: NextRequest) =>
  forOrganizer({ needsToken: true }, async () => {
    const id = eventId.safeParse(request.nextUrl.searchParams.get('event'))
    if (!id.success) return refuse(400, 'invalid', 'Pick an event first.')
    const state = await openRace(sanityApi(), id.data)
    return reply(state, state.ok ? 200 : 404)
  })
