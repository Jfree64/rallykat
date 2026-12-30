import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createTapSource } from '../../app/lib/raceNight/lapSource.ts'
import {
  formatMs, isRunOver, newRun, proposeResult, recordLap, standingOf, toggleDnf, undoLap,
} from '../../app/lib/raceNight/timing.ts'
import type { HeatRun, LapEvent } from '../../app/lib/raceNight/types.ts'

const lap = (riderId: string, at: number): LapEvent => ({ riderId, at, source: 'tap' })
const two = ['a', 'b']
const three = ['a', 'b', 'c']
const run = (riders: string[], laps: number, ...events: [string, number][]): HeatRun =>
  events.reduce((r, [id, at]) => recordLap(r, lap(id, at), riders, laps), newRun(0))

test('counts laps, splits and the finish from timestamps', () => {
  const r = run(two, 2, ['a', 10_000], ['b', 11_000], ['a', 21_000])
  assert.deepEqual(standingOf(r, 'a', 2), {
    riderId: 'a', laps: 2, lapsLeft: 0, splits: [10_000, 11_000], finishMs: 21_000, dnf: false,
  })
  assert.equal(standingOf(r, 'b', 2).lapsLeft, 1)
  assert.equal(isRunOver(r, two, 2), false)
  assert.equal(isRunOver(recordLap(r, lap('b', 22_000), two, 2), two, 2), true)
})

test('ignores bounces, extra laps and strangers', () => {
  const r = run(two, 2, ['a', 10_000])
  assert.equal(recordLap(r, lap('a', 10_400), two, 2), r)
  assert.equal(recordLap(r, lap('z', 20_000), two, 2), r)
  const done = run(two, 1, ['a', 10_000])
  assert.equal(recordLap(done, lap('a', 20_000), two, 1), done)
  assert.equal(recordLap(newRun(0), lap('a', 200), two, 1).laps.length, 0)
})

test('time never runs backwards when the clock is corrected', () => {
  const r = run(two, 2, ['a', 10_000], ['b', 4_000])
  assert.equal(r.laps[1].at, 10_000)
})

test('undo takes back the last tap and reopens a finished heat', () => {
  const r = run(two, 1, ['a', 10_000], ['b', 12_000])
  assert.equal(isRunOver(undoLap(r), two, 1), false)
  assert.equal(undoLap(newRun(0)).laps.length, 0)
  const ended = { ...run(two, 2, ['a', 10_000]), endedAt: 15_000 }
  assert.deepEqual([undoLap(ended).endedAt, undoLap(ended).laps.length], [null, 1])
})

test('proposes the winner from the finishing order', () => {
  const p = proposeResult(run(two, 1, ['b', 10_000], ['a', 11_000]), two, 1)
  assert.deepEqual([p.winner, p.second, p.tooClose], ['b', null, false])
  const q = proposeResult(run(three, 1, ['c', 10_000], ['a', 11_000], ['b', 12_000]), three, 1)
  assert.deepEqual([q.winner, q.second], ['c', 'a'])
})

test('leaves a photo finish to the organizer', () => {
  const p = proposeResult(run(two, 1, ['a', 10_000], ['b', 10_100]), two, 1)
  assert.deepEqual([p.winner, p.tooClose], [null, true])
  const q = proposeResult(run(three, 1, ['a', 9_000], ['b', 10_000], ['c', 10_050]), three, 1)
  assert.deepEqual([q.winner, q.second, q.tooClose], ['a', null, true])
})

test('DNF: the other rider is proposed, and nobody finishing proposes nobody', () => {
  const one = toggleDnf(run(two, 2, ['a', 10_000]), 'a')
  assert.equal(proposeResult(one, two, 2).winner, 'b')
  assert.equal(isRunOver(one, two, 2), false)
  const both = toggleDnf(one, 'b')
  assert.equal(isRunOver(both, two, 2), true)
  assert.equal(proposeResult(both, two, 2).winner, null)
  assert.deepEqual(toggleDnf(both, 'b').dnf, ['a'])
})

test('a missed tap doesn’t guess when the heat is ended early', () => {
  const r = { ...run(two, 2, ['a', 10_000]), endedAt: 30_000 }
  assert.equal(proposeResult(r, two, 2).winner, null)
  assert.equal(recordLap(r, lap('b', 31_000), two, 2), r)
})

test('formats times', () => {
  assert.deepEqual([0, 9_840, 64_250, 125_000].map(formatMs), ['0.0', '9.8', '1:04.2', '2:05.0'])
})

test('laps can come from any source', () => {
  const seen: LapEvent[] = []
  const source = createTapSource(() => 42)
  const stop = source.subscribe((event) => seen.push(event))
  source.tap('a')
  stop()
  source.tap('b')
  assert.deepEqual(seen, [{ riderId: 'a', at: 42, source: 'tap' }])
})
