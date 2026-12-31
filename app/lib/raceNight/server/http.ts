import 'server-only'
import { revalidatePath } from 'next/cache'
import { NextResponse, type NextRequest } from 'next/server'
import type { z } from 'zod'
import { ACCESS_MESSAGES, organizerProblem, type AccessProblem } from './access'
import { createSanityApi, SanityRefused, SanityUnavailable, type SanityApi } from './sanityApi'

const MAX_BODY = 400_000

// Also for adding courses on /map. The second is its older name. Either will do, if it has Editor permission.
export const writeToken = () =>
  process.env.SANITY_API_WRITE_TOKEN?.trim() || process.env.SANITY_WRITE_TOKEN?.trim() || undefined

export const sanityApi = (token = writeToken()): SanityApi =>
  createSanityApi({
    projectId: process.env.NEXT_PUBLIC_SANITY_ID ?? '',
    dataset: process.env.NEXT_PUBLIC_SANITY_DATASET ?? '',
    token,
  })

export const reply = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })

export const refuse = (status: number, code: string, message: string) => reply({ ok: false, code, message }, status)

const STATUS: Partial<Record<AccessProblem, number>> = { 'signed-out': 401, unavailable: 503 }

/** Runs a route for organizers only, and turns failures into answers the app can explain. */
export async function forOrganizer(
  { needsToken }: { needsToken: boolean },
  run: () => Promise<NextResponse>,
): Promise<NextResponse> {
  const problem = await organizerProblem()
  if (problem) return refuse(STATUS[problem] ?? 403, problem, ACCESS_MESSAGES[problem])
  if (needsToken && !writeToken()) {
    return refuse(503, 'no-token', 'Results can’t be saved online: SANITY_API_WRITE_TOKEN isn’t set in Netlify.')
  }
  try {
    return await run()
  } catch (error) {
    if (error instanceof SanityUnavailable) return refuse(504, 'unavailable', error.message)
    if (error instanceof SanityRefused) return refuse(502, 'refused', error.message)
    console.error('Race night request failed:', error)
    return refuse(500, 'error', 'Something went wrong on the server.')
  }
}

/** Reads a JSON body from this site only. Returns an error response if it's no good. */
export async function readBody<T>(request: NextRequest, schema: z.ZodType<T>): Promise<T | NextResponse> {
  // Sign-in is a cookie, so don't take writes that another site's page sent.
  const from = request.headers.get('sec-fetch-site')
  const isJson = request.headers.get('content-type')?.startsWith('application/json')
  if ((from && from !== 'same-origin') || !isJson) return refuse(403, 'cross-site', 'That request didn’t come from this app.')
  const text = await request.text()
  if (text.length > MAX_BODY) return refuse(413, 'too-big', 'That’s too much data for one race night.')
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return refuse(400, 'invalid', 'That request couldn’t be read.')
  }
  const parsed = schema.safeParse(json)
  if (parsed.success) return parsed.data
  const [issue] = parsed.error.issues
  return refuse(400, 'invalid', `This race night didn’t pass the checks: ${issue?.message ?? 'unknown problem'}`)
}

/** Clears cached pages that show results, riders or standings. */
export function refreshPublicPages() {
  revalidatePath('/events/[event]', 'page')
  revalidatePath('/players')
  revalidatePath('/players/[player]', 'page')
  revalidatePath('/u/[username]', 'page')
  revalidatePath('/u/[username]/card', 'page')
  revalidatePath('/leaderboard')
  revalidatePath('/leaderboard/[series]', 'page')
  revalidatePath('/api/players')
}
