import assert from 'node:assert/strict'
import { test } from 'node:test'
import { votePhase, voteWinner, votingClosesAt } from './courseVote.ts'

const at = (iso: string) => Date.parse(iso)
// 8 PM in New York on January 14.
const race = { date: '2027-01-14', optionCount: 3 }

test('voting closes at 8 PM the night before', () => {
  assert.equal(votingClosesAt(race), at('2027-01-14T01:00:00Z'))
})

test('an event can set its own closing time, but not one after the race starts', () => {
  assert.equal(votingClosesAt({ ...race, votingCloses: '2027-01-12T17:00:00Z' }), at('2027-01-12T17:00:00Z'))
  assert.equal(votingClosesAt({ ...race, votingCloses: '2027-01-20T17:00:00Z' }), at('2027-01-15T01:00:00Z'))
})

test('without a date, voting is open until it is closed by hand', () => {
  assert.equal(votingClosesAt({ optionCount: 3 }), null)
  assert.equal(votePhase({ optionCount: 3 }, at('2027-01-10T00:00:00Z')), 'open')
  assert.equal(votePhase({ optionCount: 3, hasCourse: true }, at('2027-01-10T00:00:00Z')), 'closed')
})

test('voting follows the race from secret to over', () => {
  const phase = (iso: string) => votePhase(race, at(iso))
  assert.equal(phase('2027-01-08T00:59:00Z'), null) // Still secret.
  assert.equal(phase('2027-01-08T01:00:00Z'), 'open') // A week before.
  assert.equal(phase('2027-01-14T00:59:59Z'), 'open')
  assert.equal(phase('2027-01-14T01:00:00Z'), 'closed')
  assert.equal(phase('2027-01-15T04:59:59Z'), 'closed') // Racing.
  assert.equal(phase('2027-01-15T05:00:00Z'), null)
})

test('a course picked by an organizer ends the vote', () => {
  assert.equal(votePhase({ ...race, hasCourse: true }, at('2027-01-10T00:00:00Z')), 'closed')
})

test('there is no vote without courses to pick from', () => {
  const now = at('2027-01-10T00:00:00Z')
  assert.equal(votePhase({ date: race.date }, now), null)
  assert.equal(votePhase({ ...race, optionCount: null }, now), null)
  assert.equal(votePhase({ ...race, optionCount: 1 }, now), null)
})

test('the most votes win', () => {
  assert.equal(voteWinner(['a', 'b', 'c'], { a: 2, b: 5, c: 4 }), 'b')
  assert.equal(voteWinner(['a', 'b', 'c'], { c: 1 }), 'c')
})

test('a tie or no votes has no winner', () => {
  assert.equal(voteWinner(['a', 'b', 'c'], { a: 3, b: 3, c: 1 }), null)
  assert.equal(voteWinner(['a', 'b', 'c'], {}), null)
})

test('votes for a course that was taken off the list do not count', () => {
  assert.equal(voteWinner(['a', 'b'], { a: 1, gone: 9 }), 'a')
  assert.equal(voteWinner(['a', 'b'], { gone: 9 }), null)
})
