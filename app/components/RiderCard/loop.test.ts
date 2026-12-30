import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LOOP_SECONDS, loopPose, nearestTurn, type Pose } from './loop.ts'

const keys = Object.keys(loopPose(0)) as (keyof Pose)[]
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

test('the end of the loop runs into the start', () => {
  const [end, start] = [loopPose(LOOP_SECONDS - 0.001), loopPose(0)]
  for (const key of keys) {
    const gap = key === 'turn' || key === 'bike' ? wrap(end[key] - start[key]) : end[key] - start[key]
    assert.ok(Math.abs(gap) < 1, `${key} jumps by ${gap}`)
  }
})

test('it opens on the front and shows the back in the middle', () => {
  assert.equal(Math.cos(loopPose(0).turn), 1)
  assert.equal(Math.cos(loopPose(5.5).turn), -1)
})

test('the bike makes a full turn before the card flips', () => {
  const flips = Array.from({ length: 800 }, (_, i) => i / 100).find((t) => Math.cos(loopPose(t).turn) < 0)!
  assert.ok(loopPose(flips).bike > Math.PI * 2)
})

test('angles take the short way round', () => {
  assert.equal(nearestTurn(0, Math.PI * 2 - 0.1), Math.PI * 2)
  assert.equal(nearestTurn(Math.PI, 0.1), Math.PI)
})
