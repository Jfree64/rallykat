import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PROVISIONAL_POINTS, scoreFieldFor } from '../../app/lib/raceNight/config'
import { confirmHeat, correctResult, fillWithRedemption, heatRiders, withdrawRider } from '../../app/lib/raceNight/night'
import { pointsDelta, pointsFor } from '../../app/lib/raceNight/points'
import { decidedCount, heatsFingerprint, toSanityHeats } from '../../app/lib/raceNight/sanityHeats'
import type { Night, RiderId } from '../../app/lib/raceNight/types'
import { getHeat, race, raceAll, started } from './helpers'

const pointsOf = (night: Night, id: RiderId) => pointsFor(night).find((p) => p.rider === id)!

test('24 riders: 1, 2 and 3 for rounds, then 7, 6 and 5', () => {
  const tally = new Map<number, number>()
  for (const p of pointsFor(raceAll(started(24)))) tally.set(p.points!, (tally.get(p.points!) ?? 0) + 1)
  assert.deepEqual([...tally].sort(([a], [b]) => a - b), [[1, 12], [2, 6], [3, 3], [5, 1], [6, 1], [7, 1]])
})

test('16 riders: a two-up final scores 7 and 6', () => {
  const night = raceAll(started(16))
  const [first, second] = heatRiders(night.heats.at(-1)!)
  assert.deepEqual([pointsOf(night, first).points, pointsOf(night, second).points], [7, 6])
})

test('riders still racing have no points yet', () => {
  const night = race(started(16), 'r1h01', 'p01')
  assert.deepEqual([pointsOf(night, 'p01').points, pointsOf(night, 'p02').points], [null, 1])
})

// Will's night at one of last season's races: out in round 1, won two redemption heats, 1 point.
test('points lock at the first loss, however far redemption goes', () => {
  let night = started(17)
  night = race(night, 'r1h01', 'p01')
  night = race(night, 'r1h02')
  night = fillWithRedemption(night, 'r1h10', 0, 'p02')
  night = fillWithRedemption(night, 'r1h10', 1, 'p04')
  night = confirmHeat(night, 'r1h10', { winner: 'p02' }, 1)
  // Then all the way to winning the final.
  night = raceAll(night, (heat) => (heatRiders(heat).includes('p02') ? 'p02' : heatRiders(heat)[0]))
  const p02 = pointsOf(night, 'p02')
  assert.deepEqual([p02.place, p02.points, p02.outLevel], [1, 1, 1])
  // The places behind them are still scored as finished.
  assert.equal(pointsOf(night, night.heats.at(-1)!.result!.second!).points, 6)
})

test('a first-timer in a redemption heat still scores', () => {
  let night = started(17) // p17 is the odd one out in r1h09.
  night = race(night, 'r1h01', 'p01')
  night = fillWithRedemption(night, 'r1h09', 1, 'p02')
  night = confirmHeat(night, 'r1h09', { winner: 'p02' }, 1)
  assert.equal(toSanityHeats(night).find((h) => h._key === 'r1h09')!.redemption, true)
  assert.equal(pointsOf(night, 'p17').points, 1)
})

test('dropping out scores the round they left in, and a no-show scores nothing', () => {
  let night = race(started(16), 'r1h01', 'p01')
  night = withdrawRider(withdrawRider(night, 'p01'), 'p03')
  assert.equal(pointsOf(night, 'p01').points, 2)
  assert.equal(pointsOf(night, 'p03').points, 0)
})

test('leaving before the final scores last place in it', () => {
  let night = started(24)
  while (night.heats.filter((h) => !h.result).length > 1) night = race(night, night.heats.find((h) => !h.result)!.id)
  const [a, b, c] = heatRiders(getHeat(night, 'r4h01'))
  night = confirmHeat(withdrawRider(night, c), 'r4h01', { winner: a }, 1)
  assert.deepEqual([a, b, c].map((id) => pointsOf(night, id).points), [7, 6, 5])
})

test('the night’s own table is used', () => {
  const night = raceAll(started(4))
  const custom = { ...night, points: { rounds: [2, 0, 0], final: [10, 8, 0] } }
  assert.deepEqual(pointsFor(custom).map((p) => p.points).sort((a, b) => a! - b!), [2, 2, 8, 10])
  assert.deepEqual(PROVISIONAL_POINTS.final, [7, 6, 5])
})

test('a correction adds only the difference', () => {
  const before = [{ rider: 'a', points: 7 }, { rider: 'b', points: 6 }, { rider: 'c', points: 1 }]
  const after = [{ rider: 'a', points: 6 }, { rider: 'b', points: 7 }, { rider: 'd', points: 1 }]
  assert.deepEqual(pointsDelta(after, before), [
    { rider: 'a', delta: -1 }, { rider: 'b', delta: 1 }, { rider: 'd', delta: 1 }, { rider: 'c', delta: -1 },
  ])
  assert.deepEqual(pointsDelta(before, before), [])
})

test('maps each series to its season field, and leaves new ones unset', () => {
  assert.equal(scoreFieldFor('Most Wanted'), 'mwScore')
  assert.equal(scoreFieldFor(' empire  fall '), 'efScore')
  assert.equal(scoreFieldFor('NYC Spring 2025'), 'score')
  for (const series of ['Home for the Holidays', '', null, 'constructor']) assert.equal(scoreFieldFor(series), null)
})

test('publishes the heats the site already understands', () => {
  const night = raceAll(started(24))
  const heats = toSanityHeats(night)
  assert.deepEqual([1, 2, 3, 4].map((l) => heats.filter((h) => h.level === l).length), [12, 6, 3, 1])
  const final = heats.at(-1)!
  assert.equal(final.players[0]._ref, final.winner!._ref)
  assert.equal(final.players[1]._ref, final.second!._ref)
  assert.equal(heats[0].times!.length, 2)
  assert.equal(heats[0].times![0].lapsMs.length, 2)
  assert.equal(new Set(heats.map((h) => h._key)).size, 22)
  assert.equal(decidedCount(heats), 22)
})

test('a walkover still lists the rider who didn’t show', () => {
  const night = confirmHeat(withdrawRider(started(16), 'p02'), 'r1h01', { winner: 'p01' }, 1)
  assert.deepEqual(toSanityHeats(night)[0].players.map((p) => p._ref), ['p01', 'p02'])
})

test('fingerprints spot changed results and ignore the empty heats of a new event', () => {
  const blank = Array.from({ length: 22 }, () => ({ level: 1, round: 1, players: [{}], redemption: false }))
  assert.equal(heatsFingerprint(blank), '')
  assert.equal(heatsFingerprint(null), '')
  const night = race(started(16), 'r1h01', 'p01')
  const print = heatsFingerprint(toSanityHeats(night))
  assert.equal(heatsFingerprint(JSON.parse(JSON.stringify(toSanityHeats(night)))), print)
  assert.notEqual(heatsFingerprint(toSanityHeats(correctResult(night, 'r1h01', { winner: 'p02' }))), print)
})
