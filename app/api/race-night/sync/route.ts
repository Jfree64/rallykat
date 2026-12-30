import { NextResponse, type NextRequest } from 'next/server'
import { syncRequest } from '../../../lib/raceNight/schema'
import { forOrganizer, readBody, refreshPublicPages, reply, sanityApi } from '../../../lib/raceNight/server/http'
import { syncNight } from '../../../lib/raceNight/server/store'

export const dynamic = 'force-dynamic'

/** Saves the whole night. Sending the same version again changes nothing. */
export const POST = (request: NextRequest) =>
  forOrganizer({ needsToken: true }, async () => {
    const body = await readBody(request, syncRequest)
    if (body instanceof NextResponse) return body
    const result = await syncNight(sanityApi(), body, new Date())
    // Also on a repeat: the first answer may have been lost before this ran.
    if (result.ok) refreshPublicPages()
    return reply(result, result.ok ? 200 : 409)
  })
