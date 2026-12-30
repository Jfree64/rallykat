import { NextResponse, type NextRequest } from 'next/server'
import { pointsRequest } from '../../../lib/raceNight/schema'
import { forOrganizer, readBody, refreshPublicPages, reply, sanityApi } from '../../../lib/raceNight/server/http'
import { seasonPoints } from '../../../lib/raceNight/server/store'

export const dynamic = 'force-dynamic'

/** Previews tonight's season points, or adds them when `confirm` names the preview. */
export const POST = (request: NextRequest) =>
  forOrganizer({ needsToken: true }, async () => {
    const body = await readBody(request, pointsRequest)
    if (body instanceof NextResponse) return body
    const result = await seasonPoints(sanityApi(), body, new Date())
    if (result.ok && body.confirm) refreshPublicPages()
    return reply(result, result.ok ? 200 : 409)
  })
