import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spring, turnFromRest } from './motion.ts'

test('turns exactly once, always the same way, then stops', () => {
  for (const seconds of [10, 15, 30]) {
    assert.equal(turnFromRest(-1, seconds), 0)
    let last = 0
    for (let t = 0; t <= seconds; t += 1 / 30) {
      const degrees = turnFromRest(t, seconds)
      assert.ok(degrees >= last)
      last = degrees
    }
    assert.ok(Math.abs(turnFromRest(seconds, seconds) - 360) < 1e-9)
    assert.equal(turnFromRest(seconds + 5, seconds), turnFromRest(seconds, seconds))
  }
})

test('springs start and end where they should', () => {
  assert.equal(spring(0), 0)
  assert.equal(spring(1), 1)
})
