import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildHeats, moveHeat, planBracket, riderCountProblem, shuffle, swapPlaces } from '../../app/lib/raceNight/bracket.ts'
import {
  addRider, clearedHeats, confirmHeat, correctResult, fillWithRedemption, heatRiders, isFinished, nextHeat, nightProblem,
  openPlaces, readyHeats, redemptionPool, reinstateRider, reopenHeat, sameName, setDraw, setRun, startRacing, unstart,
  withdrawRider,
} from '../../app/lib/raceNight/night.ts'
import { nightResults } from '../../app/lib/raceNight/results.ts'
import { newRun } from '../../app/lib/raceNight/timing.ts'
import type { Night } from '../../app/lib/raceNight/types.ts'
import { getHeat, ids, race, raceAll, rider, seeded, started } from './helpers.ts'

test('uses the smallest bracket that fits', () => {
  const shape = (n: number) => {
    const plan = planBracket(n)!
    return [plan.size, plan.heatsPerRound.join('/'), plan.finalSize, plan.redemption]
  }
  assert.deepEqual(shape(4), [4, '2/1', 2, 0])
  assert.deepEqual(shape(5), [6, '3/1', 3, 1])
  assert.deepEqual(shape(7), [8, '4/2/1', 2, 1])
  assert.deepEqual(shape(12), [12, '6/3/1', 3, 0])
  assert.deepEqual(shape(16), [16, '8/4/2/1', 2, 0])
  assert.deepEqual(shape(17), [24, '12/6/3/1', 3, 7])
  assert.deepEqual(shape(24), [24, '12/6/3/1', 3, 0])
})

test('explains counts that don’t fit', () => {
  for (const n of [0, 3, 25]) {
    assert.equal(planBracket(n), null)
    assert.ok(riderCountProblem(n))
  }
  assert.match(riderCountProblem(3)!, /Add 1 more rider\b/)
  assert.match(riderCountProblem(26)!, /remove 2/)
  assert.throws(() => buildHeats(ids(3)), /at least 4/)
})

test('laps are round + 1, and always 4 in the final', () => {
  const laps = (n: number) => [...new Map(buildHeats(ids(n)).map((h) => [h.level, h.laps])).values()]
  assert.deepEqual(laps(24), [2, 3, 4, 4])
  assert.deepEqual(laps(4), [2, 4])
})

test('an odd rider out races redemption, after enough full heats', () => {
  const heats = buildHeats(ids(19)).filter((h) => h.level === 1)
  assert.deepEqual(heats.map((h) => heatRiders(h).length), [2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 0, 0])
})

test('shuffle keeps everyone and swap moves two', () => {
  assert.deepEqual(shuffle(ids(20), seeded(1)).sort(), ids(20))
  assert.notDeepEqual(shuffle(ids(20), seeded(1)), ids(20))
  assert.deepEqual(swapPlaces(['a', 'b', 'c'], 0, 2), ['c', 'b', 'a'])
  assert.deepEqual(swapPlaces(['a', 'b'], 0, 9), ['a', 'b'])
})

test('moving a heat keeps its pair, and the odd rider out stays last', () => {
  const draw = ['a', 'b', 'c', 'd', 'e', 'f', 'g']
  assert.deepEqual(moveHeat(draw, 0, 2), ['c', 'd', 'e', 'f', 'a', 'b', 'g'])
  assert.deepEqual(moveHeat(draw, 2, 0), ['e', 'f', 'a', 'b', 'c', 'd', 'g'])
  for (const [from, to] of [[1, 1], [0, 3], [3, 0], [-1, 0], [0, 0.5]]) assert.deepEqual(moveHeat(draw, from, to), draw)
})

test('every rider count from 4 to 24 finishes with a sound bracket', () => {
  for (let n = 4; n <= 24; n++) {
    const night = raceAll(started(n))
    assert.ok(isFinished(night), `${n} riders`)
    assert.equal(nightProblem(night), null)
    assert.ok(night.heats.every((h) => heatRiders(h).length === h.slots.length))
    assert.equal(nightResults(night).length, n)
  }
})

test('redemption is only for riders who are out, and never pairs a rider with themselves', () => {
  let night = started(17)
  assert.deepEqual(redemptionPool(night, 'r1h09'), [])
  assert.deepEqual(openPlaces(night, getHeat(night, 'r1h10')), [0, 1])
  night = race(night, 'r1h01', 'p01')
  assert.deepEqual(redemptionPool(night, 'r1h10'), ['p02'])
  assert.throws(() => fillWithRedemption(night, 'r1h10', 0, 'p01'), /already out/)
  assert.throws(() => fillWithRedemption(night, 'r1h02', 0, 'p02'), /isn’t free/)
  night = fillWithRedemption(night, 'r1h10', 0, 'p02')
  assert.throws(() => fillWithRedemption(night, 'r1h10', 1, 'p02'), /already out/)
  // Nor two heats at once.
  assert.deepEqual(redemptionPool(night, 'r1h11'), [])
})

test('a redeemed winner advances, and a redeemed loser can come back again', () => {
  let night = started(17)
  for (const id of ['r1h01', 'r1h02', 'r1h03']) night = race(night, id)
  night = fillWithRedemption(night, 'r1h10', 0, 'p02')
  night = fillWithRedemption(night, 'r1h10', 1, 'p04')
  night = confirmHeat(night, 'r1h10', { winner: 'p02' }, 1)
  assert.equal(getHeat(night, 'r2h05').slots[1].rider, 'p02')
  assert.ok(!redemptionPool(night, 'r1h11').includes('p02'))
  assert.ok(redemptionPool(night, 'r1h11').includes('p04'))
  // First-time redemptions are suggested before repeats.
  assert.equal(redemptionPool(night, 'r1h11')[0], 'p06')
})

test('a double-tapped confirm changes nothing', () => {
  const once = confirmHeat(started(16), 'r1h01', { winner: 'p01' }, 1)
  assert.equal(confirmHeat(once, 'r1h01', { winner: 'p02' }, 2), once)
})

test('refuses impossible results', () => {
  const night = started(24)
  assert.throws(() => confirmHeat(night, 'r1h01', { winner: 'p09' }, 1), /one of the riders/)
  assert.throws(() => confirmHeat(night, 'r2h01', { winner: 'p01' }, 1), /aren’t finished/)
  let late = night
  while (nextHeat(late)!.level < 4) late = race(late, nextHeat(late)!.id)
  const [a, b] = heatRiders(nextHeat(late)!)
  assert.throws(() => confirmHeat(late, 'r4h01', { winner: a }, 1), /second/)
  assert.throws(() => confirmHeat(late, 'r4h01', { winner: a, second: a }, 1), /second/)
  assert.throws(() => confirmHeat(late, 'r4h01', { winner: null }, 1), /needs a winner/)
  assert.ok(isFinished(confirmHeat(late, 'r4h01', { winner: a, second: b }, 1)))
})

test('correcting a winner clears only the heats that depended on it', () => {
  let night = started(16)
  for (let i = 0; i < 12; i++) night = race(night, nextHeat(night)!.id) // Rounds 1 and 2
  const after = correctResult(night, 'r1h01', { winner: 'p02' })
  assert.deepEqual(clearedHeats(night, after, 'r1h01').map((h) => h.id), ['r2h01'])
  assert.equal(getHeat(after, 'r2h01').slots[0].rider, 'p02')
  assert.equal(getHeat(after, 'r3h01').slots[0].rider, null)
  assert.ok(getHeat(after, 'r2h02').result)
  assert.equal(getHeat(after, 'r1h01').result!.seq, getHeat(night, 'r1h01').result!.seq)
  assert.equal(nightProblem(after), null)
  assert.ok(isFinished(raceAll(after)))
})

test('correcting a loser who had been redeemed undoes the redemption too', () => {
  let night = started(17)
  for (const id of ['r1h01', 'r1h02', 'r1h03']) night = race(night, id)
  night = fillWithRedemption(night, 'r1h10', 0, 'p02')
  night = fillWithRedemption(night, 'r1h10', 1, 'p04')
  night = confirmHeat(night, 'r1h10', { winner: 'p02' }, 1)
  const after = correctResult(night, 'r1h01', { winner: 'p02' })
  assert.deepEqual(clearedHeats(night, after, 'r1h01').map((h) => h.id), ['r1h10'])
  assert.deepEqual(heatRiders(getHeat(after, 'r1h10')), ['p04'])
  assert.equal(getHeat(after, 'r2h05').slots[1].rider, null)
  assert.equal(nightProblem(after), null)
})

test('changing only second place in the final clears nothing', () => {
  const night = raceAll(started(24))
  const [a, b, c] = heatRiders(getHeat(night, 'r4h01'))
  const after = correctResult(night, 'r4h01', { winner: a, second: c })
  assert.notEqual(getHeat(night, 'r4h01').result!.second, c)
  assert.deepEqual([getHeat(after, 'r4h01').result!.second, clearedHeats(night, after, 'r4h01')], [c, []])
  assert.ok(b)
})

test('a heat can be run again', () => {
  let night = race(started(16), 'r1h01')
  night = reopenHeat(night, 'r1h01')
  assert.equal(getHeat(night, 'r1h01').run, null)
  assert.equal(getHeat(night, 'r2h01').slots[0].rider, null)
  assert.equal(getHeat(race(night, 'r1h01', 'p02'), 'r2h01').slots[0].rider, 'p02')
})

test('reopening a heat also clears a walkover that was decided without its winner', () => {
  let night = race(race(started(8), 'r1h01', null), 'r1h02', 'p03')
  night = confirmHeat(night, 'r2h01', { winner: 'p03' }, 1)
  assert.equal(getHeat(night, 'r2h01').result!.walkover, true)
  const after = reopenHeat(night, 'r1h01')
  assert.equal(nightProblem(after), null)
  assert.deepEqual(clearedHeats(night, after, 'r1h01').map((h) => h.id), ['r2h01'])
  assert.deepEqual(heatRiders(getHeat(race(after, 'r1h01', 'p01'), 'r2h01')), ['p01', 'p03'])
})

test('someone who left can be taken out of a heat that’s run again', () => {
  let night = withdrawRider(race(started(8), 'r1h01', 'p01'), 'p01')
  night = reopenHeat(night, 'r1h01')
  assert.deepEqual(heatRiders(getHeat(night, 'r1h01')), ['p01', 'p02'])
  night = withdrawRider(night, 'p01')
  assert.deepEqual([heatRiders(getHeat(night, 'r1h01')), night.withdrawn], [['p02'], ['p01']])
  assert.equal(withdrawRider(night, 'p01'), night)
  night = confirmHeat(night, 'r1h01', { winner: 'p02' }, 1)
  assert.equal(getHeat(night, 'r2h01').slots[0].rider, 'p02')
  assert.equal(nightProblem(night), null)
})

test('a dropout can be a walkover, replaced, or put back', () => {
  let night = race(started(16), 'r1h01', 'p01')
  night = withdrawRider(night, 'p04')
  assert.deepEqual(openPlaces(night, getHeat(night, 'r1h02')), [1])

  const walkover = confirmHeat(night, 'r1h02', { winner: 'p03' }, 1)
  assert.equal(getHeat(walkover, 'r1h02').result!.walkover, true)
  assert.throws(() => reinstateRider(walkover, 'p04'), /decided without them/)

  const replaced = fillWithRedemption(night, 'r1h02', 1, 'p02')
  assert.deepEqual(heatRiders(getHeat(replaced, 'r1h02')), ['p03', 'p02'])

  const back = reinstateRider(night, 'p04')
  assert.deepEqual(getHeat(back, 'r1h02').slots, getHeat(started(16), 'r1h02').slots)
  assert.deepEqual(back.withdrawn, [])
})

test('a dropout who won their last heat leaves the next round open', () => {
  let night = race(race(started(16), 'r1h01'), 'r1h02')
  night = withdrawRider(night, 'p01')
  const heat = getHeat(night, 'r2h01')
  assert.deepEqual(openPlaces(night, heat), [0])
  assert.ok(!redemptionPool(night, 'r2h01').includes('p01'))
  night = fillWithRedemption(night, 'r2h01', 0, 'p02')
  assert.equal(nightProblem(night), null)
  // Someone already out can go home as well, so they stop being suggested.
  assert.ok(!redemptionPool(withdrawRider(night, 'p04'), 'r2h02').includes('p04'))
})

test('nobody finishing opens the next place to redemption', () => {
  let night = race(race(started(16), 'r1h01', null), 'r1h02')
  assert.deepEqual(openPlaces(night, getHeat(night, 'r2h01')), [0])
  night = fillWithRedemption(night, 'r2h01', 0, 'p02')
  assert.equal(nightProblem(night), null)
  assert.ok(isFinished(raceAll(night)))
})

test('a running heat can’t lose a rider by accident', () => {
  const night = setRun(started(16), 'r1h01', newRun(5))
  assert.throws(() => withdrawRider(night, 'p01'), /running/)
  assert.equal(nextHeat(night)!.id, 'r1h01')
})

test('late riders can join until a heat has been run', () => {
  const night = started(16)
  assert.throws(() => addRider(night, rider('late')), /registration is closed/)
  const draw = addRider(unstart(night), rider('late'))
  assert.equal(draw.draw.at(-1), 'late')
  assert.equal(startRacing(draw).heats.length, 22)
  assert.throws(() => unstart(race(night, 'r1h01')), /already been run/)
  assert.throws(() => setDraw(draw, ids(16)), /doesn’t match/)
})

test('finds people already registered under the same name', () => {
  const people = [{ name: 'Zoë B.', nickname: 'Zo' }, { name: '小林', nickname: null }]
  assert.equal(sameName(people, 'zoe b').length, 1)
  assert.equal(sameName(people, 'ZO').length, 1)
  assert.equal(sameName(people, '小林').length, 1)
  assert.equal(sameName(people, '!!').length, 0)
})

test('refuses brackets that were tampered with', () => {
  const good = race(race(started(16), 'r1h01'), 'r1h02')
  assert.equal(nightProblem(good), null)
  const edit = (change: (night: Night) => void) => {
    const copy = structuredClone(good)
    change(copy)
    return nightProblem(copy)
  }
  assert.ok(edit((n) => { n.heats[8].slots[0].rider = 'p02' }))
  assert.ok(edit((n) => { n.heats[0].slots[0].rider = 'p05' }))
  assert.ok(edit((n) => { n.heats[2].slots[0].redemption = true }))
  assert.ok(edit((n) => { n.heats.pop() }))
  assert.ok(edit((n) => { n.heats[0].result!.winner = 'nobody' }))
  assert.ok(edit((n) => { n.heats[1].result!.seq = 1 }))
})

test('300 messy random nights stay sound', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const random = seeded(seed)
    const pick = <T>(items: T[]): T => items[Math.floor(random() * items.length)]
    let night = started(4 + Math.floor(random() * 21))
    for (let step = 0; step < 90; step++) {
      const decided = night.heats.filter((h) => h.result)
      const roll = random()
      if (roll < 0.06 && decided.length) night = reopenHeat(night, pick(decided).id)
      else if (roll < 0.14 && decided.length) {
        const heat = pick(decided)
        const riders = shuffle(heatRiders(heat), random)
        if (riders.length) night = correctResult(night, heat.id, { winner: riders[0], second: riders[1] })
      } else if (roll < 0.18) night = withdrawRider(night, pick(ids(night.riders.length)))
      else if (roll < 0.21 && night.withdrawn.length) {
        try { night = reinstateRider(night, pick(night.withdrawn)) } catch { /* Their heat went ahead. */ }
      } else {
        const ready = readyHeats(night)
        if (!ready.length) continue
        const heat = pick(ready)
        // Sometimes a place stays open, for a walkover.
        for (const place of random() < 0.2 ? [] : openPlaces(night, heat)) {
          const pool = redemptionPool(night, heat.id)
          if (pool.length) night = fillWithRedemption(night, heat.id, place, pick(pool))
        }
        const riders = shuffle(heatRiders(getHeat(night, heat.id)), random)
        const isFinal = heat.id === night.heats.at(-1)!.id
        if (isFinal && !riders.length) continue
        const winner = isFinal || random() > 0.05 ? (riders[0] ?? null) : null
        night = confirmHeat(night, heat.id, { winner, second: riders[1] }, step)
      }
      assert.equal(nightProblem(night), null, `seed ${seed}, step ${step}`)
      const open = night.heats.filter((h) => !h.result).flatMap(heatRiders)
      assert.equal(new Set(open).size, open.length, `seed ${seed}: a rider is in two heats at once`)
    }
  }
})
