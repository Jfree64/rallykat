// Saves past brackets as test fixtures: rider ids and results only, never names.
//   node tests/race-night/export-fixtures.mjs
// Reads the public dataset. history.test.ts then checks the bracket rules against them.
import { mkdir, writeFile } from 'node:fs/promises'

const EVENTS = ['Imperium', 'Carthage', 'NOS']
const QUERY = `*[_type == "event" && name match $name && count(heats[defined(winner)]) == 22] | order(date desc)[0]{
  "heats": heats[]{ level, round, redemption, "players": players[]._ref, "winner": winner._ref, "second": second._ref }
}`

const project = process.env.NEXT_PUBLIC_SANITY_ID ?? 'vfgeo3o3'
const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET ?? 'production'
const folder = new URL('./fixtures/', import.meta.url)
await mkdir(folder, { recursive: true })

for (const name of EVENTS) {
  const params = new URLSearchParams({ query: QUERY, $name: JSON.stringify(name) })
  const response = await fetch(`https://${project}.api.sanity.io/v2024-01-01/data/query/${dataset}?${params}`)
  if (!response.ok) throw new Error(`${name}: Sanity answered ${response.status}`)
  const { result } = await response.json()
  if (!result) throw new Error(`${name}: no complete bracket found`)
  await writeFile(new URL(`${name.toLowerCase()}.json`, folder), `${JSON.stringify(result, null, 1)}\n`)
  console.log(`${name}: ${result.heats.length} heats`)
}
