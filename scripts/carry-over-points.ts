// Copies the season totals typed in on players to `carriedOver` on their series. It only shows what
// it would do unless you add --write, and it never changes the players. The README has the steps.
//
//   node --experimental-strip-types --env-file=.env.local scripts/carry-over-points.ts [--write]
//     --season-1 "<series>"      which series the Season 1 scores are from
//     --most-wanted "<series>"   only if it isn't called Most Wanted
//     --empire-fall "<series>"   only if it isn't called Empire Fall or Empire Fall 2025

import { mkdir, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { buildStandings } from '../app/lib/points/standings.ts'
import type { LegacyPlayer, Standing, Standings, StandingsSeries } from '../app/lib/points/types.ts'
import { applyPlan, planCarryOver } from './carryOver.ts'

const { values: options } = parseArgs({
  options: {
    write: { type: 'boolean', default: false },
    'season-1': { type: 'string' },
    'most-wanted': { type: 'string' },
    'empire-fall': { type: 'string' },
  },
})

const env = (name: string) => process.env[name]?.trim() || undefined
const projectId = env('NEXT_PUBLIC_SANITY_ID')
const dataset = env('NEXT_PUBLIC_SANITY_DATASET')
const token = env('SANITY_API_WRITE_TOKEN') ?? env('SANITY_WRITE_TOKEN')
// Only for trying the script against a copy.
const origin = env('SANITY_API_ORIGIN') ?? `https://${projectId}.api.sanity.io`

const TIMEOUT_MS = 20_000

async function request<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${origin}/v2023-05-03/data/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`Sanity answered ${response.status}: ${await response.text()}`)
  return response.json() as Promise<T>
}

type SeriesDoc = StandingsSeries & { _rev: string }
interface Data {
  series: SeriesDoc[]
  drafts: { _id: string; _rev: string }[]
  players: (LegacyPlayer & { name: string | null })[]
  raw: unknown[]
}

const load = async (): Promise<Data> => {
  const query = `{
    "series": *[_type == "series" && !(_id in path("drafts.**")) && !(_id in path("versions.**"))]{
      _id, _rev, name, startDate, "slug": slug.current, carriedFrom,
      "carriedOver": carriedOver[]{ "playerId": player._ref, points },
      "races": events[]->{ _id, date, "results": results[]{ "playerId": player._ref, points, bonusPoints } }
    },
    "drafts": *[_type == "series" && _id in path("drafts.**")]{ _id, _rev },
    "players": *[_type == "player" && !(_id in path("drafts.**")) && !(_id in path("versions.**"))]{ _id, name, mwScore, efScore, score },
    "raw": *[_type == "series"]
  }`
  const { result } = await request<{ result: Data }>(`query/${dataset}?perspective=raw`, { query })
  return result
}

function print(title: string, { seasons, career }: Standings, names: Map<string, string | null>) {
  const lines = (riders: Standing[]) =>
    riders.map(({ playerId, points, rank }) => `  ${String(rank).padStart(3)}. ${names.get(playerId) ?? playerId}: ${points}`)
  console.log(`\n=== ${title} ===`)
  for (const { name, seriesId, riders } of seasons) {
    console.log(`\n${name} (${seriesId ? 'series' : 'old field'})`)
    console.log(lines(riders).join('\n'))
  }
  console.log(`\nAll-time\n${lines(career).join('\n')}`)
}

/** Riders and points only: a season is allowed to change its name and address. */
const fingerprint = ({ seasons, career }: Standings) => JSON.stringify([seasons.map((season) => season.riders), career])

async function main() {
  if (!projectId || !dataset) throw new Error('Set NEXT_PUBLIC_SANITY_ID and NEXT_PUBLIC_SANITY_DATASET.')
  if (options.write && !token) throw new Error('Set SANITY_API_WRITE_TOKEN to write.')

  const data = await load()
  const names = new Map(data.players.map((player) => [player._id, player.name]))
  const plan = planCarryOver(data.series, data.players, {
    score: options['season-1'],
    mwScore: options['most-wanted'],
    efScore: options['empire-fall'],
  })
  const before = buildStandings(data.series, data.players)
  const after = buildStandings(applyPlan(data.series, plan), data.players)

  print('Before', before, names)
  print(options.write ? 'Planned' : 'After (nothing written yet)', after, names)
  console.log('\n=== Plan ===\n')
  for (const { field, series, carriedOver } of plan.moves) console.log(`${field}: ${carriedOver.length} riders to "${series.name}"`)
  for (const note of plan.notes) console.log(note)
  for (const problem of plan.problems) console.error(`Problem: ${problem}`)

  if (plan.problems.length > 0) throw new Error('Nothing was written. Fix the problems above first.')
  if (fingerprint(before) !== fingerprint(after)) throw new Error('The standings would change. Nothing was written.')
  console.log('\nThe standings are the same before and after.')
  if (plan.moves.length === 0) return
  if (!token) console.log('Without a token, unpublished edits to a series can’t be seen or updated.')
  if (!options.write) return console.log('This was a dry run. Add --write to save it.')

  await mkdir('backups', { recursive: true })
  const backup = `backups/points-${new Date().toISOString().replace(/[:.]/g, '-')}.json`
  await writeFile(backup, JSON.stringify({ series: data.raw, players: data.players }, null, 2), { flag: 'wx' })
  console.log(`Saved a backup to ${backup}.`)

  const mutations = plan.moves.flatMap(({ field, series, carriedOver }) => {
    const set = {
      carriedFrom: field,
      carriedOver: carriedOver.map(({ playerId, points }) => ({
        _key: `carried-${playerId}`,
        _type: 'carriedPoints',
        player: { _type: 'reference', _ref: playerId },
        points,
      })),
    }
    // An open draft gets them too, or publishing it later would take them out again.
    const draft = data.drafts.filter((doc) => doc._id === `drafts.${series._id}`)
    // If someone edits a series in the meantime, none of this is saved.
    return [series as SeriesDoc, ...draft].map((doc) => ({ patch: { id: doc._id, ifRevisionID: doc._rev, set } }))
  })
  await request(`mutate/${dataset}`, { mutations })

  const saved = await load()
  const now = buildStandings(saved.series, saved.players)
  print('After', now, names)
  if (fingerprint(now) !== fingerprint(before)) throw new Error(`Saved, but the standings changed. Compare them with ${backup}.`)
  console.log('\nSaved. The standings are the same as before.')
}

main().catch((error) => {
  console.error(`\n${error instanceof Error ? error.message : error}`)
  process.exitCode = 1
})
