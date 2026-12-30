import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pastPlayers } from '../app/lib/points/fixtures/pastRaces.ts'
import { buildStandings } from '../app/lib/points/standings.ts'
import type { StandingsSeries } from '../app/lib/points/types.ts'
import { applyPlan, planCarryOver } from './carryOver.ts'

const series: StandingsSeries[] = [
  { _id: 's1', name: 'NYC Spring 2025', startDate: '2025-03-01' },
  { _id: 's2', name: 'Empire Fall', startDate: '2025-09-01' },
  { _id: 's3', name: 'Most Wanted', startDate: '2026-04-01' },
  { _id: 's4', name: 'Home for the Holidays', startDate: '2026-12-01' },
]
const points = (all: StandingsSeries[]) => {
  const { seasons, career } = buildStandings(all, pastPlayers)
  return [seasons.map((season) => season.riders), career]
}

test('Season 1 isn’t moved until someone says where', () => {
  const plan = planCarryOver(series, pastPlayers)
  assert.deepEqual(plan.moves.map((move) => [move.field, move.series.name]), [['mwScore', 'Most Wanted'], ['efScore', 'Empire Fall']])
  assert.deepEqual(plan.problems, [])
  assert.match(plan.notes[0], /probably "NYC Spring 2025"/)
  assert.deepEqual(points(applyPlan(series, plan)), points(series))
})

test('all three seasons, by name or id, and running it again does nothing', () => {
  const chosen = { score: 'nyc spring 2025', mwScore: 's3' }
  const plan = planCarryOver(series, pastPlayers, chosen)
  assert.equal(plan.moves.length, 3)
  const after = applyPlan(series, plan)
  assert.deepEqual(points(after), points(series))
  const again = planCarryOver(after, pastPlayers, chosen)
  assert.deepEqual([again.moves, again.problems, again.notes.length], [[], [], 3])
})

test('a correction made in the Studio afterwards is kept', () => {
  const after = applyPlan(series, planCarryOver(series, pastPlayers))
  const corrected = after.map((one) => (one._id === 's3' ? { ...one, carriedOver: one.carriedOver!.slice(1) } : one))
  const again = planCarryOver(corrected, pastPlayers)
  assert.deepEqual(again.moves, [])
  assert.match(again.notes[0], /corrected there since/)
})

test('it won’t guess, and won’t count anything twice', () => {
  const problem = (all: StandingsSeries[], chosen = {}) => planCarryOver(all, pastPlayers, chosen).problems.join()
  assert.match(problem(series, { score: 'Spring' }), /no series called "Spring"/)
  assert.match(problem([...series, { ...series[2], _id: 's5' }]), /more than one/)
  assert.match(problem(series, { score: 'Empire Fall' }), /another season/)
  const raced = { ...series[2], races: [{ _id: 'nos', results: [{ playerId: 'p13', points: 7 }] }] }
  assert.match(problem([series[1], raced]), /count twice/)
  const typed = { ...series[2], carriedOver: [{ playerId: 'p13', points: 7 }] }
  assert.match(problem([series[1], typed]), /somewhere else/)
})
