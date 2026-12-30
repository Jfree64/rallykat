import { NextResponse, type NextRequest } from 'next/server'
import { eventStartsAt } from '../../(events)/races'
import { isLiveWindow, shownResults } from '../../lib/raceNight/live'

const CACHE_SECONDS = 5
const TIMEOUT_MS = 4000

// Reads past the CDN, which is what the page itself uses, to learn when newer
// results exist. Players are dereferenced so ids match what the page rendered.
const QUERY = `*[_type == "event" && slug.current == $slug][0]{
  date,
  heats[]{ level, round, players[]->{ _id }, winner->{ _id } }
}`

/**
 * Public: tells an open event page whether its results are out of date. Answers
 * are shared for a few seconds, so a crowd on their phones costs Sanity one query.
 * It only ever returns a fingerprint, and nothing at all before race night.
 */
export async function GET(request: NextRequest) {
  const slug = request.nextUrl.searchParams.get('slug') ?? ''
  if (!/^[\w-]{1,96}$/.test(slug)) return NextResponse.json({ results: null }, { status: 400 })

  const params = new URLSearchParams({ query: QUERY, $slug: JSON.stringify(slug), perspective: 'published' })
  const project = process.env.NEXT_PUBLIC_SANITY_ID
  const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET
  try {
    const response = await fetch(`https://${project}.api.sanity.io/v2024-01-01/data/query/${dataset}?${params}`, {
      next: { revalidate: CACHE_SECONDS },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!response.ok) throw new Error(`Sanity answered ${response.status}`)
    const { result } = await response.json()
    const live = result && isLiveWindow(eventStartsAt(result.date), Date.now())
    return NextResponse.json(
      { results: live ? shownResults(result.heats) : null },
      {
        headers: {
          'Cache-Control': 'public, max-age=0, must-revalidate',
          'Netlify-CDN-Cache-Control': `public, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=${CACHE_SECONDS}`,
          // Without this Netlify would ignore the slug and mix events up.
          'Netlify-Vary': 'query=slug',
        },
      },
    )
  } catch (error) {
    console.error('Error checking live results:', error)
    return NextResponse.json({ results: null }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
