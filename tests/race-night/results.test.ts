import assert from 'node:assert/strict'
import { test } from 'node:test'
import { totalPoints } from '../../app/lib/points/scoring.ts'
import {
  confirmHeat, correctResult, fillWithRedemption, heatRiders, removeRider, setBonus, setCorrection, withdrawRider,
} from '../../app/lib/raceNight/night.ts'
import { journeyOf, nightResults } from '../../app/lib/raceNight/results.ts'
import { decidedCount, raceFingerprint, toSanityHeats, toSanityResults } from '../../app/lib/raceNight/sanityHeats.ts'
import type { Night, RiderId } from '../../app/lib/raceNight/types.ts'
import { getHeat, race, raceAll, started } from './helpers.ts'

const resultOf = (night: Night, id: RiderId) => nightResults(night).find((r) => r.playerId === id)
const pointsOf = (night: Night, id: RiderId) => resultOf(night, id)?.points

function tally(night: Night) {
  const counts = new Map<number, number>()
  for (const { points } of nightResults(night)) counts.set(points, (counts.get(points) ?? 0) + 1)
  return [...counts].sort(([a], [b]) => a - b)
}

test('24 riders: 1, 2 and 3 for rounds, then 7, 6 and 5', () => {
  assert.deepEqual(tally(raceAll(started(24))), [[1, 12], [2, 6], [3, 3], [5, 1], [6, 1], [7, 1]])
})

test('16 riders: a two-up final pays 7 and 6, and the losing semi-finalists get 3', () => {
  assert.deepEqual(tally(raceAll(started(16))), [[1, 8], [2, 4], [3, 2], [6, 1], [7, 1]])
})

test('a redemption rider scores no more on the way, but gets the extra for the podium', () => {
  let night = started(17)
  for (const id of ['r1h01', 'r1h02']) night = race(night, id)
  night = fillWithRedemption(night, 'r1h10', 0, 'p02')
  night = fillWithRedemption(night, 'r1h10', 1, 'p04')
  night = confirmHeat(night, 'r1h10', { winner: 'p02' }, 1)
  while (night.heats.filter((h) => !h.result).length > 1) {
    night = race(night, night.heats.find((h) => !h.result)!.id, heatRiders(night.heats.find((h) => !h.result)!).includes('p02') ? 'p02' : undefined)
    assert.equal(pointsOf(night, 'p02'), 1)
  }
  const final = getHeat(night, 'r4h01')
  const winner = heatRiders(final).find((id) => id !== 'p02')!
  night = confirmHeat(night, 'r4h01', { winner, second: 'p02' }, 1)
  assert.deepEqual([resultOf(night, 'p02')!.place, pointsOf(night, 'p02')], [2, 3])
  assert.deepEqual(journeyOf(night.heats, 'p02'), { outLevel: 1, redeemed: 1 })
})

test('a rider whose first race is against a redemption rider gets nothing for winning it', () => {
  let night = started(17) // p17 is the odd one out in r1h09.
  night = race(night, 'r1h01', 'p01')
  night = fillWithRedemption(night, 'r1h09', 1, 'p02')
  night = confirmHeat(night, 'r1h09', { winner: 'p17' }, 1)
  assert.equal(toSanityHeats(night).find((h) => h._key === 'r1h09')!.redemption, true)
  assert.equal(pointsOf(night, 'p17'), 1)
})

test('dropping out keeps what they had, and a no-show gets nothing', () => {
  let night = race(started(16), 'r1h01', 'p01')
  night = withdrawRider(withdrawRider(night, 'p01'), 'p03')
  assert.equal(pointsOf(night, 'p01'), 2)
  night = confirmHeat(night, 'r1h02', { winner: 'p04' }, 1)
  assert.equal(resultOf(night, 'p03'), undefined)
  // The bracket still shows who wasn't there.
  assert.deepEqual(toSanityHeats(night)[1].players.map((p) => p._ref), ['p03', 'p04'])
})

test('beating someone who fills in for a dropout still counts', () => {
  let night = withdrawRider(race(started(16), 'r1h01', 'p01'), 'p04')
  night = fillWithRedemption(night, 'r1h02', 1, 'p02')
  night = confirmHeat(night, 'r1h02', { winner: 'p03' }, 1)
  assert.equal(toSanityHeats(night)[1].redemption, false)
  assert.deepEqual([pointsOf(night, 'p03'), pointsOf(night, 'p02')], [2, 1])
})

test('a redemption rider who leaves just opens the place again', () => {
  let night = started(17)
  for (const id of ['r1h01', 'r1h02', 'r1h03']) night = race(night, id)
  night = withdrawRider(fillWithRedemption(night, 'r1h09', 1, 'p02'), 'p02')
  night = confirmHeat(fillWithRedemption(night, 'r1h09', 1, 'p04'), 'r1h09', { winner: 'p17' }, 1)
  assert.equal(toSanityHeats(night).find((h) => h._key === 'r1h09')!.redemption, true)
})

test('everyone in a heat nobody won still showed up', () => {
  const night = race(started(16), 'r1h01', null)
  assert.deepEqual([pointsOf(night, 'p01'), pointsOf(night, 'p02')], [1, 1])
})

test('a corrected winner moves the points', () => {
  const night = raceAll(started(16))
  const [first, second] = heatRiders(night.heats.at(-1)!)
  const after = correctResult(night, night.heats.at(-1)!.id, { winner: second })
  assert.deepEqual([pointsOf(after, first), pointsOf(after, second)], [6, 7])
})

test('bonuses and corrections survive everything but leaving the race', () => {
  let night: Night = { ...started(16), phase: 'register', heats: [] }
  night = setBonus(night, 'p01', { points: 1, reason: ' Costume ' })
  night = setBonus(night, 'p02', { points: 1, reason: 'Costume' })
  assert.deepEqual(night.bonuses.p01, { points: 1, reason: 'Costume' })
  assert.equal(setBonus(night, 'p01', { points: 1, reason: 'Costume' }), night, 'a double tap changes nothing')
  assert.equal(setBonus(night, 'nobody', { points: 1 }), night)
  assert.deepEqual(Object.keys(removeRider(night, 'p01').bonuses), ['p02'])

  let racing = raceAll({ ...started(16), bonuses: night.bonuses }, (heat) => heatRiders(heat)[0])
  assert.equal(totalPoints(resultOf(racing, 'p01')!), 8)
  racing = setCorrection(racing, 'p02', 4)
  assert.deepEqual([pointsOf(racing, 'p02'), totalPoints(resultOf(racing, 'p02')!)], [4, 5])
  assert.equal(pointsOf(setCorrection(racing, 'p02', null), 'p02'), 1)
  assert.equal(Object.keys(setBonus(racing, 'p01', null).bonuses).length, 1)
})

test('someone who came in costume but never raced gets just the bonus', () => {
  let night = setBonus(started(16), 'p02', { points: 1, reason: 'Costume' })
  night = confirmHeat(withdrawRider(night, 'p02'), 'r1h01', { winner: 'p01' }, 1)
  assert.deepEqual([pointsOf(night, 'p02'), resultOf(night, 'p02')!.bonusPoints], [0, 1])
})

test('the series’ own rules are used', () => {
  const night = { ...raceAll(started(4)), rules: { showUp: 2, perWin: 0, places: [10, 8], defaultBonus: 1 } }
  assert.deepEqual(tally(night), [[2, 2], [10, 1], [12, 1]])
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

test('a final one rider missed still publishes', () => {
  let night = started(24)
  while (night.heats.filter((h) => !h.result).length > 1) night = race(night, night.heats.find((h) => !h.result)!.id)
  const [a, b, c] = heatRiders(getHeat(night, 'r4h01'))
  night = confirmHeat(withdrawRider(night, c), 'r4h01', { winner: a }, 1)
  assert.deepEqual(toSanityHeats(night).at(-1)!.players.map((p) => p._ref), [a, b])
  assert.deepEqual([a, b, c].map((id) => [pointsOf(night, id), resultOf(night, id)!.place]), [[7, 1], [6, 2], [4, null]])
})

test('fingerprints spot changed results and ignore the empty heats of a new event', () => {
  const blank = Array.from({ length: 22 }, () => ({ level: 1, round: 1, players: [{}], redemption: false }))
  assert.equal(raceFingerprint(blank), '')
  assert.equal(raceFingerprint(null, []), '')
  const night = setBonus(raceAll(started(16)), 'p01', { points: 1, reason: 'Costume' })
  const heats = toSanityHeats(night)
  const results = toSanityResults(nightResults(night))
  const print = raceFingerprint(heats, results)
  assert.equal(raceFingerprint(JSON.parse(JSON.stringify(heats)), JSON.parse(JSON.stringify(results))), print)
  assert.notEqual(raceFingerprint(heats), print)
  assert.notEqual(raceFingerprint(heats, results.map((r, i) => (i ? r : { ...r, points: 1 }))), print)
})
