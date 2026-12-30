import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pastRace, type RaceName } from '../../app/lib/points/fixtures/pastRaces.ts'
import { scoreRace } from '../../app/lib/points/scoring.ts'
import { planBracket } from '../../app/lib/raceNight/bracket.ts'
import {
  clearRedemption, confirmHeat, fillWithRedemption, heatRiders, isFinished, isReady, nightProblem, redemptionPool, withdrawRider,
} from '../../app/lib/raceNight/night.ts'
import { nightResults } from '../../app/lib/raceNight/results.ts'
import { heatId } from '../../app/lib/raceNight/bracket.ts'
import { toSanityHeats } from '../../app/lib/raceNight/sanityHeats.ts'
import type { Night } from '../../app/lib/raceNight/types.ts'
import { getHeat, startedWith } from './helpers.ts'

// Runs three real nights through the app, heat by heat, the way they went.

const RACES: { name: RaceName; riders: number }[] = [
  { name: 'Imperium', riders: 19 },
  { name: 'Carthage', riders: 21 },
  { name: 'NOS', riders: 17 },
]

/** Puts exactly these riders in a heat, or returns null if they aren't free yet. */
function lineUp(night: Night, id: string, riders: string[]): Night | null {
  if (!isReady(night, getHeat(night, id))) return null
  for (const place of getHeat(night, id).slots.keys()) night = clearRedemption(night, id, place)
  for (const rider of heatRiders(getHeat(night, id))) {
    // Won their way here, but someone else raced: they'd gone home.
    if (!riders.includes(rider)) night = withdrawRider(night, rider)
  }
  for (const rider of riders) {
    if (heatRiders(getHeat(night, id)).includes(rider)) continue
    const place = getHeat(night, id).slots.findIndex((slot) => !slot.rider)
    if (place < 0 || !redemptionPool(night, id).includes(rider)) return null
    night = fillWithRedemption(night, id, place, rider)
  }
  return night
}

function replay(name: RaceName): { night: Night; order: string[] } {
  const heats = pastRace(name)
  const first = heats.filter((heat) => heat.level === 1)
  // Whoever wasn't in an earlier heat was drawn into that place.
  const draw = [...new Set(first.flatMap((heat) => heat.players))]
  let night = startedWith(draw)
  const order: string[] = []
  const left = [...heats]
  while (left.length) {
    // Some redemption heats were run after round 2 had begun, so take the first that can go ahead.
    const at = left.findIndex(({ level, round, players }) => lineUp(night, heatId(level!, round!), players))
    assert.ok(at >= 0, `${name}: stuck before ${left.map((h) => heatId(h.level!, h.round!)).join(', ')}`)
    const [heat] = left.splice(at, 1)
    const id = heatId(heat.level!, heat.round!)
    night = confirmHeat(lineUp(night, id, heat.players)!, id, heat, order.length + 1)
    assert.equal(nightProblem(night), null)
    order.push(id)
  }
  return { night, order }
}

for (const { name, riders } of RACES) {
  test(`${name}: the bracket is the one the app draws for ${riders} riders`, () => {
    const heats = pastRace(name)
    const plan = planBracket(riders)!
    assert.equal(new Set(heats.flatMap((heat) => heat.players)).size, riders)
    assert.deepEqual([1, 2, 3, 4].map((level) => heats.filter((heat) => heat.level === level).length), plan.heatsPerRound)
    const places = heats.filter((heat) => heat.level === 1).flatMap((heat) => heat.players).length
    assert.equal(places - riders, plan.redemption)
  })

  test(`${name}: the app can run it as it went, and scores it the same`, () => {
    const { night } = replay(name)
    assert.ok(isFinished(night))
    const points = (results: ReturnType<typeof scoreRace>) =>
      Object.fromEntries(results.map((result) => [result.playerId, [result.points, result.place]]))
    assert.deepEqual(points(nightResults(night)), points(scoreRace(pastRace(name))))
    const published = toSanityHeats(night)
    assert.deepEqual(
      published.map((heat) => [heat.winner?._ref, heat.second?._ref ?? null]),
      pastRace(name).map((heat) => [heat.winner, heat.second]),
    )
  })
}

test('Imperium: whoever replaces a winner who went home isn’t an error, or a redemption heat', () => {
  const { night } = replay('Imperium')
  assert.ok(night.withdrawn.includes('p33'))
  const heat = toSanityHeats(night).find((one) => one._key === 'r3h03')!
  assert.equal(heat.redemption, false)
  assert.deepEqual(heat.players.map((player) => player._ref).sort(), ['p38', 'p50'])
})
