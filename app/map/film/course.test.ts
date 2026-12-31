import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createLine, pointAt } from './course.ts'

const square = [
  { lat: 0, lon: 0 },
  { lat: 0, lon: 1 },
  { lat: 1, lon: 1 },
  { lat: 1, lon: 0 },
  { lat: 0, lon: 0 },
]

test('fits the course in a circle around its middle, with north up', () => {
  const line = createLine(square, false)!
  assert.equal(line.closed, true)
  for (const [x, y] of line.flat) assert.ok(Math.abs(Math.hypot(x, y) - 1) < 0.01)
  assert.ok(line.flat[0][0] < 0 && line.flat[0][1] > 0)
  assert.deepEqual(line.along.map((a) => Number(a.toFixed(2))), [0, 0.25, 0.5, 0.75, 1])
})

test('reverse runs the same course the other way, and leaves the original alone', () => {
  const track = square.slice(0, 4)
  const line = createLine(track, true)!
  assert.deepEqual(line.points, track.toReversed())
  assert.deepEqual(track[0], { lat: 0, lon: 0 })
  assert.equal(line.closed, false)
})

test('thins out long tracks but keeps both ends', () => {
  const track = Array.from({ length: 4321 }, (_, i) => ({ lat: Math.sin(i / 500), lon: i / 4321 }))
  const line = createLine(track, false)!
  assert.ok(line.points.length <= 501)
  assert.deepEqual([line.points[0], line.points.at(-1)], [track[0], track.at(-1)])
})

test('has nothing to draw without a track', () => {
  assert.equal(createLine([{ lat: 1, lon: 1 }], false), null)
})

test('finds places along the course', () => {
  const line = createLine(square, false)!
  const at = (distance: number) => pointAt(line, line.flat, distance).map((n) => Number(n.toFixed(2)))
  assert.deepEqual(at(0), line.flat[0].map((n) => Number(n.toFixed(2))))
  assert.deepEqual(at(0.125).map(Math.abs), [0, 0.71])
  assert.deepEqual(at(1), at(0))
})
