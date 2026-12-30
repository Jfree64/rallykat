import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { RaceHeat } from '../../lib/sanity'
import { getBestTimes } from './stats.ts'

const heat = (laps: number[], finished = true): RaceHeat => ({
  label: 'Round 1',
  redemption: false,
  won: true,
  winnerId: 'a',
  opponents: [],
  laps,
  totalMs: finished && laps.length ? laps.reduce((sum, lap) => sum + lap, 0) : null,
})

test('the fastest lap and heat can be from different races', () => {
  const times = getBestTimes([
    { name: 'Snake', heats: [heat([30_000, 31_000])] },
    { name: 'Wrench', heats: [heat([29_000, 40_000]), heat([])] },
  ])
  assert.deepEqual(times, [
    { label: 'Fastest lap', ms: 29_000, race: 'Wrench' },
    { label: 'Fastest heat', ms: 61_000, race: 'Snake' },
  ])
})

test('a lap counts in a heat they did not finish, but the heat does not', () => {
  assert.deepEqual(getBestTimes([{ name: 'Snake', heats: [heat([30_000], false)] }]), [
    { label: 'Fastest lap', ms: 30_000, race: 'Snake' },
  ])
})

test('heats of one lap only count once', () => {
  assert.equal(getBestTimes([{ name: 'Snake', heats: [heat([30_000])] }]).length, 1)
})

test('there are none without timed heats', () => {
  assert.deepEqual(getBestTimes([{ name: 'Snake', heats: [heat([])] }]), [])
})
