import { NextResponse } from 'next/server'
import { organizerProblem } from '../../lib/raceNight/server/access'

// Depends on who's signed in and on settings read at runtime.
export const dynamic = 'force-dynamic'

/** Whether the nav should show organizers' links. It doesn't protect anything: pages and actions check for themselves. */
export async function GET() {
  const problem = await organizerProblem()
  // The account couldn't be checked, which isn't a no. The nav asks again later.
  const status = problem === 'unavailable' ? 503 : 200
  return NextResponse.json({ organizer: problem === null }, { status, headers: { 'Cache-Control': 'private, no-store' } })
}
