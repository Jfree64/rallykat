import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_POINTS_RULES } from './defaultRules.ts'
import { pastPlayers, pastRace, type RaceName } from './fixtures/pastRaces.ts'
import { findFinal, resolveRules, scoreRace, totalPoints } from './scoring.ts'
import type { RiderResult, ScoredHeat } from './types.ts'

const pointsOf = (results: RiderResult[]) => Object.fromEntries(results.map((result) => [result.playerId, result.points]))

const heat = (level: number, round: number, players: string, winner: string | null, more: Partial<ScoredHeat> = {}): ScoredHeat => ({
  level,
  round,
  players: players.split(' '),
  winner,
  ...more,
})

/** Riders whose points from these races add up to more than the score typed in for them. */
function above(races: RaceName[], field: 'mwScore' | 'efScore') {
  const totals: Record<string, number> = {}
  for (const race of races) {
    for (const [id, points] of Object.entries(pointsOf(scoreRace(pastRace(race))))) totals[id] = (totals[id] ?? 0) + points
  }
  const typed = new Map(pastPlayers.map((player) => [player._id, player[field] ?? null]))
  return Object.fromEntries(Object.entries(totals).filter(([id, points]) => points > (typed.get(id) ?? 0)))
}

test('past races never come out above the typed scores, except where none was entered', () => {
  assert.deepEqual(above(['Imperium', 'Carthage'], 'efScore'), { p14: 1 })
  assert.deepEqual(above(['NOS'], 'mwScore'), { p46: 2, p45: 1 })
  for (const [id, field] of [['p14', 'efScore'], ['p46', 'mwScore'], ['p45', 'mwScore']] as const) {
    assert.equal(pastPlayers.find((player) => player._id === id)?.[field] ?? null, null)
  }
})

test('two wins are exactly the 14 points in the Studio', () => {
  const total = (['Imperium', 'Carthage'] as const).map((race) => pointsOf(scoreRace(pastRace(race))).p53)
  assert.deepEqual(total, [7, 7])
  assert.equal(pastPlayers.find((player) => player._id === 'p53')?.efScore, 14)
})

test('the podium adds 3, 2 and 1 to what a rider already has', () => {
  const [first, second, third] = scoreRace(pastRace('Imperium'))
  assert.deepEqual([first.playerId, first.place, first.points], ['p53', 1, 7])
  assert.deepEqual([second.playerId, second.place, second.points], ['p25', 2, 6])
  // Won round 1 and lost round 2, then raced on because the winner of that heat didn't.
  assert.deepEqual([third.playerId, third.place, third.points], ['p50', 3, 3])
})

test('p25’s Empire Fall score only fits if a redemption rider’s podium is added on', () => {
  // 2nd at Imperium without losing before it, and 3rd at Carthage through redemption.
  const total = (['Imperium', 'Carthage'] as const).map((race) => pointsOf(scoreRace(pastRace(race))).p25)
  assert.deepEqual(total, [6, 3])
  assert.equal(pastPlayers.find((player) => player._id === 'p25')?.efScore, 10)
})

test('a redemption rider on the podium gets the same extra as anyone', () => {
  const nos = scoreRace(pastRace('NOS')).find((result) => result.playerId === 'p41')
  assert.deepEqual([nos?.place, nos?.points], [2, 3])
  const carthage = scoreRace(pastRace('Carthage')).find((result) => result.playerId === 'p25')
  assert.deepEqual([carthage?.place, carthage?.points], [3, 3])
})

test('going out in round 1, 2 or 3 is worth 1, 2 or 3', () => {
  const points = pointsOf(scoreRace(pastRace('Carthage')))
  assert.deepEqual([points.p33, points.p15, points.p43], [1, 2, 3])
})

test('nobody earns anything for progressing after a loss, or in a redemption heat', () => {
  const points = pointsOf(
    scoreRace([
      heat(1, 1, 'a b', 'a'),
      heat(1, 2, 'c d', 'c'),
      heat(1, 3, 'b d', 'b', { redemption: true }),
      heat(1, 4, 'e d', 'e', { redemption: true }),
      heat(2, 1, 'a b', 'b'),
      heat(2, 2, 'c e', 'c'),
      heat(3, 1, 'b c', null),
    ]),
  )
  assert.equal(points.b, 1)
  assert.equal(points.e, 1, 'only raced in redemption, but showed up')
  assert.equal(points.d, 1)
})

test('heats count in racing order, however they were entered', () => {
  const heats = [heat(1, 1, 'a b', 'b'), heat(2, 1, 'a c', 'a'), heat(2, 2, 'd e', 'd')]
  assert.equal(pointsOf(scoreRace(heats)).a, 1)
  assert.deepEqual(scoreRace(heats.toReversed()), scoreRace(heats))
})

test('a final of two has no third place', () => {
  const results = scoreRace([
    heat(1, 1, 'a b', 'a'),
    heat(1, 2, 'c d', 'c'),
    heat(1, 3, 'e f', 'e'),
    heat(1, 4, 'g h', 'g'),
    heat(2, 1, 'a c', 'a'),
    heat(2, 2, 'e g', 'e'),
    heat(3, 1, 'a e', 'e'),
  ])
  assert.deepEqual(results.map(({ playerId, points, place }) => [playerId, points, place]).slice(0, 4), [
    ['e', 6, 1],
    ['a', 5, 2],
    ['c', 2, null],
    ['g', 2, null],
  ])
})

test('losing the semi-final of a four-round night is worth 3', () => {
  const nos = pastRace('NOS').map((one) => (one.level === 4 ? { ...one, players: ['p13', 'p25'], winner: 'p13', second: null } : one))
  const points = pointsOf(scoreRace(nos))
  assert.deepEqual([points.p13, points.p25, points.p19, points.p38], [7, 6, 3, 3])
})

test('without second written down, only the winner of a final of three has a place', () => {
  const results = scoreRace(pastRace('Imperium').map((one) => ({ ...one, second: null })))
  assert.deepEqual(results.filter((result) => result.place).map((result) => result.playerId), ['p53'])
})

test('heats that weren’t raced don’t count', () => {
  assert.deepEqual(scoreRace([heat(1, 1, 'a b', null)]), [])
  assert.deepEqual(pointsOf(scoreRace([heat(1, 1, 'a b', 'a'), heat(1, 2, 'c d', null)])), { a: 2, b: 1 })
})

test('riders in a heat nobody won still showed up, and are out', () => {
  const points = pointsOf(scoreRace([heat(1, 1, 'a b', null, { nobodyWon: true }), heat(2, 1, 'a c', 'a'), heat(2, 2, 'd e', 'd')]))
  assert.deepEqual([points.a, points.b], [1, 1])
})

test('heats raced out of order count in the order they were raced', () => {
  // b lost heat 2 first, then replaced a dropout in heat 1.
  const heats = [heat(1, 1, 'a b', 'b', { order: 2 }), heat(1, 2, 'b c', 'c', { order: 1 })]
  assert.equal(pointsOf(scoreRace(heats)).b, 1)
})

test('the final pays its places even when a redemption rider was brought into it', () => {
  const heats = pastRace('Imperium').map((one) => (one.level === 4 ? { ...one, redemption: true } : one))
  assert.deepEqual(pointsOf(scoreRace(heats)), pointsOf(scoreRace(pastRace('Imperium'))))
})

test('one round isn’t a final', () => {
  assert.equal(findFinal([heat(1, 1, 'a b', 'a')]), null)
  assert.equal(findFinal([heat(1, 1, 'a b', 'a'), heat(1, 2, 'c d', 'c')]), null)
})

test('a bonus goes on top and keeps its reason', () => {
  const bonuses = { p53: { points: 1, reason: ' Costume ' }, p02: { points: 2 } }
  const results = scoreRace(pastRace('Imperium'), { bonuses })
  const winner = results.find((result) => result.playerId === 'p53')!
  assert.deepEqual([winner.points, winner.bonusPoints, winner.bonusReason, totalPoints(winner)], [7, 1, 'Costume', 8])
  assert.equal(totalPoints(results.find((result) => result.playerId === 'p02')!), 3)
})

test('a series can score differently, and gets the defaults for the rest', () => {
  assert.deepEqual(resolveRules(null), DEFAULT_POINTS_RULES)
  assert.deepEqual(resolveRules({ places: [], showUp: null }), DEFAULT_POINTS_RULES)
  assert.equal(resolveRules({ showUp: 0 }).showUp, 0)

  const points = pointsOf(scoreRace(pastRace('Carthage'), { rules: { showUp: 2, perWin: 3, places: [20, 10] } }))
  assert.deepEqual([points.p53, points.p41, points.p43], [31, 21, 8])
  assert.equal(points.p25, 5, 'third isn’t listed, so it adds nothing')
})
