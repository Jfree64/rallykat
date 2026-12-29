import { NextResponse } from 'next/server'
import { eventStartsAt, isMoreThanWeekAway } from '../../(events)/races'
import { getEventMapItems } from '../../lib/sanity'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const now = Date.now()
    // Races stay secret until a week out, like on the homepage. The course and name would give one away.
    const items = (await getEventMapItems()).filter(({ date }) => {
      const startsAt = eventStartsAt(date)
      return startsAt === null || !isMoreThanWeekAway(startsAt, now)
    })
    return NextResponse.json({ items })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
