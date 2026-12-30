import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pastPlayers, pastRace } from './fixtures/pastRaces.ts'
import { scoreRace } from './scoring.ts'
import { buildStandings, comparePlayers, getSeasonPoints, hasTypedTotals } from './standings.ts'
import type { LegacyField, StandingsSeries } from './types.ts'

const series = (name: string, startDate: string, more: Partial<StandingsSeries> = {}): StandingsSeries => ({
  _id: `series-${name}`,
  name,
  startDate,
  ...more,
})

const carried = (field: LegacyField) => ({
  carriedFrom: field,
  carriedOver: pastPlayers.filter((player) => player[field]).map((player) => ({ playerId: player._id, points: player[field]! })),
})

const migrated = [
  series('NYC Spring 2025', '2025-03-01', carried('score')),
  series('Empire Fall', '2025-09-10', carried('efScore')),
  series('Most Wanted', '2026-04-10', carried('mwScore')),
]

const board = (riders: { playerId: string; points: number; rank: number }[], count: number) =>
  riders.slice(0, count).map(({ playerId, points, rank }) => [rank, playerId, points])

test('before any new data, standings come from the old fields', () => {
  const standings = buildStandings([series('Home for the Holidays', '2026-12-01')], pastPlayers)
  assert.equal(standings.legacyOnly, true)
  assert.deepEqual(standings.seasons.map((season) => season.name), ['Most Wanted', 'Empire Fall', 'Season 1'])
  assert.deepEqual(board(standings.seasons[0].riders, 5), [
    [1, 'p13', 13],
    [2, 'p25', 11],
    [3, 'p41', 9],
    [4, 'p26', 6],
    [4, 'p50', 6],
  ])
  // As the site did it: a rank for Most Wanted only.
  assert.deepEqual(getSeasonPoints(standings, 'p25').map(({ name, points, rank }) => [name, points, rank]), [
    ['Most Wanted', 11, 2],
    ['Empire Fall', 10, null],
    ['Season 1', 10, null],
  ])
})

test('ties share a rank and the next rider is one lower', () => {
  const { seasons } = buildStandings([], pastPlayers)
  const mw = seasons[0].riders
  assert.deepEqual([mw.find((r) => r.playerId === 'p50')?.rank, mw.find((r) => r.playerId === 'p32')?.rank], [4, 5])
})

test('carrying the old totals over changes nothing but where they live', () => {
  const before = buildStandings([], pastPlayers)
  const after = buildStandings(migrated, pastPlayers)
  assert.equal(after.legacyOnly, false)
  assert.deepEqual(after.seasons.map((season) => season.riders), before.seasons.map((season) => season.riders))
  assert.deepEqual(after.career, before.career)
  assert.equal(after.seasons[2].name, 'NYC Spring 2025')
})

test('seasons can be carried over one at a time', () => {
  const after = buildStandings([migrated[1]], pastPlayers)
  assert.deepEqual(after.seasons.map((season) => [season.name, season.seriesId]), [
    ['Most Wanted', null],
    ['Empire Fall', 'series-Empire Fall'],
    ['Season 1', null],
  ])
  assert.deepEqual(after.career, buildStandings([], pastPlayers).career)
})

test('totals typed straight into an old season don’t count twice', () => {
  const byHand = series('Most Wanted', '2026-04-10', { carriedOver: carried('mwScore').carriedOver })
  assert.deepEqual(buildStandings([byHand], pastPlayers).career, buildStandings([], pastPlayers).career)
})

test('a new series adds up its races and leads the list, migrated or not', () => {
  const races = [
    { _id: 'one', results: scoreRace(pastRace('Imperium'), { bonuses: { p53: { points: 1, reason: 'Costume' } } }) },
    { _id: 'two', results: scoreRace(pastRace('Carthage')) },
  ]
  const holidays = series('Home for the Holidays', '2026-12-01', { races })
  for (const rest of [[], migrated]) {
    const standings = buildStandings([holidays, ...rest], pastPlayers)
    assert.equal(standings.legacyOnly, false)
    assert.equal(standings.seasons[0].name, 'Home for the Holidays')
    assert.deepEqual(board(standings.seasons[0].riders, 2), [
      [1, 'p53', 15],
      [2, 'p25', 8],
    ])
    assert.equal(standings.career.find((rider) => rider.playerId === 'p53')?.points, 15 + 14)
    assert.deepEqual(getSeasonPoints(standings, 'p53').map((season) => season.rank), [1, 2])
  }
})

test('a corrected result changes the totals', () => {
  const total = (points: number) =>
    buildStandings([series('New', '2027-01-01', { races: [{ _id: 'one', results: [{ playerId: 'a', points }] }] })]).career
  assert.deepEqual(total(3), [{ playerId: 'a', points: 3, rank: 1 }])
  assert.deepEqual(total(5), [{ playerId: 'a', points: 5, rank: 1 }])
})

test('races in a season with typed totals never count twice', () => {
  const races = [{ _id: 'nos', results: scoreRace(pastRace('NOS')) }]
  assert.equal(hasTypedTotals(migrated[2]), true)
  assert.equal(hasTypedTotals({ name: 'most wanted ' }), true, 'even before it’s migrated')
  assert.equal(hasTypedTotals({ name: 'Home for the Holidays' }), false)
  const plain = buildStandings(migrated, pastPlayers)
  assert.deepEqual(buildStandings([migrated[0], migrated[1], { ...migrated[2], races }], pastPlayers), plain)
  assert.deepEqual(buildStandings([series('Most Wanted', '2026-04-10', { races })], pastPlayers), buildStandings([], pastPlayers))
})

test('missing references and a race listed twice are harmless', () => {
  const race = { _id: 'one', results: [{ playerId: 'a', points: 2 }, { points: 9 }, null] }
  const { career } = buildStandings([series('New', '2027-01-01', { carriedOver: [{ playerId: null, points: 4 }], races: [race, race, null] })])
  assert.deepEqual(career, [{ playerId: 'a', points: 2, rank: 1 }])
})

test('two series with the same slug get an address each, and none takes the all-time one', () => {
  const races = [{ _id: 'one', results: [{ playerId: 'a', points: 2 }] }]
  const { seasons } = buildStandings([
    series('A', '2027-01-01', { slug: 'same', races }),
    series('B', '2027-02-01', { slug: 'same', races }),
    series('C', '2027-03-01', { slug: 'all-time', races }),
  ])
  assert.deepEqual(seasons.map((season) => season.key), ['series-C', 'series-B', 'same'])
})

test('riders on the same points are ordered by the season before, then by name', () => {
  const standings = buildStandings([], pastPlayers)
  const sorted = [
    { _id: 'p26', name: 'Zed' },
    { _id: 'p50', name: 'Yan' },
    { _id: 'new', name: 'bo' },
    { _id: 'newer', name: 'Al' },
  ].sort(comparePlayers(standings))
  assert.deepEqual(sorted.map((player) => player._id), ['p50', 'p26', 'newer', 'new'])
})
