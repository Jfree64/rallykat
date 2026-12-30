import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { LegacyField } from '../../app/lib/points/types.ts'
import { correctResult, heatRiders, reopenHeat, setBonus } from '../../app/lib/raceNight/night.ts'
import { nightSchema, syncRequest } from '../../app/lib/raceNight/schema.ts'
import {
  createSanityApi, SanityConflict, SanityRefused, SanityUnavailable, type Mutation, type SanityApi,
} from '../../app/lib/raceNight/server/sanityApi.ts'
import { openRace, syncNight, type Failure } from '../../app/lib/raceNight/server/store.ts'
import type { Night } from '../../app/lib/raceNight/types.ts'
import { getHeat, ids, race, raceAll, started } from './helpers.ts'

type Doc = Record<string, any> & { _id: string; _rev: string } // eslint-disable-line @typescript-eslint/no-explicit-any

/** Just enough Sanity to check revisions, transactions and lost answers. */
class FakeSanity implements SanityApi {
  docs = new Map<string, Doc>()
  series: { name: string; carriedFrom?: LegacyField } | null = { name: 'Home for the Holidays' }
  writes = 0
  private rev = 0
  /** Runs once, right before the next write lands. */
  beforeWrite: (() => void) | null = null
  /** The next write goes through but its answer is lost. */
  loseAnswer = false

  put(doc: Record<string, unknown> & { _id: string }) {
    this.docs.set(doc._id, { ...structuredClone(doc), _rev: `rev${++this.rev}` } as Doc)
  }

  async query<T>(groq: string, params: Record<string, unknown> = {}): Promise<T> {
    const get = (id: unknown) => structuredClone(this.docs.get(id as string)) ?? null
    if (groq.includes('"race"')) {
      const event = get(params.id)
      return {
        event: event && { ...event, heats: event.heats ?? null, results: event.results ?? null, series: this.series },
        race: get(params.raceId),
        draft: this.docs.has(params.draftId as string),
      } as T
    }
    return (params.ids as string[]).filter((id) => this.docs.has(id)) as T
  }

  async mutate(mutations: Mutation[]) {
    const hook = this.beforeWrite
    this.beforeWrite = null
    hook?.()
    const next = structuredClone(this.docs)
    const rev = `rev${++this.rev}`
    for (const mutation of mutations as any[]) { // eslint-disable-line @typescript-eslint/no-explicit-any
      if (mutation.create) {
        if (next.has(mutation.create._id)) throw new SanityConflict()
        next.set(mutation.create._id, { ...mutation.create, _rev: rev })
      } else if (mutation.createIfNotExists) {
        const doc = mutation.createIfNotExists
        if (!next.has(doc._id)) next.set(doc._id, { ...doc, _rev: rev })
      } else {
        const { id, ifRevisionID, set, unset = [] } = mutation.patch
        const doc = next.get(id)
        if (!doc) throw new SanityConflict()
        if (ifRevisionID && ifRevisionID !== doc._rev) throw new SanityConflict()
        Object.assign(doc, set)
        for (const key of unset) delete doc[key]
        doc._rev = rev
      }
    }
    this.docs = next
    this.writes++
    if (this.loseAnswer) {
      this.loseAnswer = false
      throw new SanityUnavailable()
    }
  }
}

const NOW = new Date('2026-01-01T02:00:00Z')
const PHONE = 'phone-aaaa'
const OTHER = 'phone-bbbb'

function setup(riders = 24) {
  const api = new FakeSanity()
  const emptyHeats = Array.from({ length: 22 }, () => ({ level: 1, round: 1, players: [], redemption: false }))
  api.put({ _id: 'event1', _type: 'event', name: 'Test', heats: emptyHeats })
  for (const id of ids(riders)) api.put({ _id: id, _type: 'player', name: id })
  return api
}

const at = (night: Night, version: number): Night => ({ ...night, version })
const sync = (api: SanityApi, night: Night, extra: Record<string, unknown> = {}, deviceId = PHONE) =>
  syncNight(api, syncRequest.parse({ deviceId, night, ...extra }), NOW)
const code = (result: { ok: true } | Failure) => (result.ok ? 'ok' : result.code)

test('saves over the empty heats of a new event, once per version', async () => {
  const api = setup()
  const night = at(race(started(24), 'r1h01'), 5)
  assert.equal(code(await sync(api, night)), 'ok')
  assert.equal(api.docs.get('event1')!.heats.length, 22)
  assert.equal(api.docs.get('event1')!.name, 'Test')
  assert.equal(code(await sync(api, night)), 'ok')
  assert.equal(api.writes, 1)
})

test('registration is saved privately and leaves the event alone', async () => {
  const api = setup()
  const before = api.docs.get('event1')!._rev
  const night: Night = { ...started(24), phase: 'draw', heats: [] }
  assert.equal(code(await sync(api, night)), 'ok')
  assert.equal(api.docs.get('event1')!._rev, before)
  assert.ok(api.docs.has('raceNight.event1'))
})

test('a lost answer is safe to retry', async () => {
  const api = setup()
  const night = at(race(started(24), 'r1h01'), 5)
  api.loseAnswer = true
  await assert.rejects(sync(api, night), SanityUnavailable)
  assert.equal(code(await sync(api, night)), 'ok')
  assert.equal(api.writes, 1)
})

test('stops at results typed in by hand, and replaces only the ones agreed to', async () => {
  const api = setup()
  const typed = [{ level: 1, round: 1, players: [{ _ref: 'p01' }, { _ref: 'p02' }], winner: { _ref: 'p01' } }]
  api.put({ _id: 'event1', _type: 'event', heats: typed })
  const night = at(started(24), 2)
  const stopped = (await sync(api, night)) as Failure
  assert.equal(stopped.code, 'foreign-heats')
  assert.equal(stopped.heats!.decided, 1)
  assert.deepEqual(api.docs.get('event1')!.heats, typed)
  assert.equal(code(await sync(api, night, { replaceHeats: 'something-else' })), 'foreign-heats')
  assert.equal(code(await sync(api, night, { replaceHeats: stopped.heats!.fingerprint })), 'ok')

  // Someone fixes a heat in the Studio between two saves.
  const doc = api.docs.get('event1')!
  doc.heats[0].winner = { _ref: 'p02' }
  api.put(doc)
  assert.equal(code(await sync(api, at(race(night, 'r1h01'), 3))), 'foreign-heats')
  const state = await openRace(api, 'event1')
  assert.ok(state.ok && state.foreignHeats)
})

test('saving registration doesn’t use up the agreement to replace heats', async () => {
  const api = setup()
  api.put({ _id: 'event1', _type: 'event', heats: [{ level: 1, round: 1, players: [{ _ref: 'p01' }, { _ref: 'p02' }] }] })
  const state = await openRace(api, 'event1')
  const replaceHeats = (state.ok && state.foreignHeats?.fingerprint) || undefined
  // The app forgets the agreement once heatsWritten is true, and not before.
  const registered = await sync(api, { ...started(24), phase: 'draw', heats: [], version: 2 }, { replaceHeats })
  assert.ok(registered.ok && !registered.heatsWritten)
  assert.equal(code(await sync(api, at(started(24), 3))), 'foreign-heats')
  const racing = await sync(api, at(started(24), 3), { replaceHeats })
  assert.ok(racing.ok && racing.heatsWritten)
})

test('a second phone has to take over from exactly what it saw', async () => {
  const api = setup()
  const mine = at(race(started(24), 'r1h01'), 5)
  await sync(api, mine)
  const theirs = at(race(started(24), 'r1h01', 'p02'), 6)
  const stopped = (await sync(api, theirs, {}, OTHER)) as Failure
  assert.deepEqual([stopped.code, stopped.online!.version, stopped.online!.night!.version], ['other-device', 5, 5])
  assert.equal(code(await sync(api, theirs, { takeOver: { deviceId: PHONE, version: 4 } }, OTHER)), 'other-device')
  assert.equal(code(await sync(api, theirs, { takeOver: { deviceId: PHONE, version: 5 } }, OTHER)), 'ok')
  assert.equal(code(await sync(api, at(race(mine, 'r1h02'), 7))), 'other-device')
})

test('a phone that lost its copy can’t overwrite the newer one online', async () => {
  const api = setup()
  await sync(api, at(race(started(24), 'r1h01'), 30))
  assert.equal(code(await sync(api, at(started(24), 2))), 'other-device')
  assert.equal(code(await sync(api, at(started(24), 30))), 'other-device')
})

test('a write that lands in between is re-checked, not overwritten', async () => {
  const api = setup()
  api.beforeWrite = () => api.put({ ...api.docs.get('event1')!, name: 'Renamed' })
  assert.equal(code(await sync(api, at(started(24), 2))), 'ok')
  assert.equal(api.docs.get('event1')!.name, 'Renamed')
})

test('creates new riders once they’re in a bracket', async () => {
  const api = setup(23)
  const night = started(24)
  night.riders[23] = { ...night.riders[23], name: 'New Kid', isNew: true }
  await sync(api, { ...night, phase: 'draw', heats: [], version: 1 })
  assert.ok(!api.docs.has('p24'))
  await sync(api, at(night, 2))
  const player = api.docs.get('p24')!
  assert.deepEqual([player._type, player.name, player.nickname], ['player', 'New Kid', 'New Kid'])
})

test('names riders who were deleted, and warns about a Studio draft', async () => {
  const api = setup(23)
  assert.equal(code(await sync(api, at(started(24), 2))), 'riders-missing')
  assert.equal(code(await syncNight(new FakeSanity(), { deviceId: PHONE, night: started(24) }, NOW)), 'event-missing')
  const drafty = setup()
  drafty.put({ _id: 'drafts.event1', _type: 'event' })
  const done = await sync(drafty, at(started(24), 2))
  assert.ok(done.ok && done.hasDraft)
})

const resultsOf = (api: FakeSanity) => api.docs.get('event1')!.results as { _key: string; points: number; player: { _ref: string } }[] | undefined
const total = (api: FakeSanity) => resultsOf(api)?.reduce((sum, row) => sum + row.points, 0)

test('points go up with the last heat, in the same write, and come down if it’s reopened', async () => {
  const api = setup()
  const night = raceAll(started(24))
  await sync(api, at(reopenHeat(night, 'r4h01'), 40))
  assert.equal(resultsOf(api), undefined)
  await sync(api, at(night, 41))
  assert.equal(resultsOf(api)!.length, 24)
  assert.equal(total(api), 12 + 12 + 9 + 18)
  assert.equal(api.writes, 2)
  await sync(api, at(reopenHeat(night, 'r4h01'), 42))
  assert.equal(resultsOf(api), undefined)
})

test('sending a finished night again never adds anything', async () => {
  const api = setup()
  const night = raceAll(started(24))
  api.loseAnswer = true
  await assert.rejects(sync(api, at(night, 40)), SanityUnavailable)
  const answers = await Promise.all([40, 40, 41, 42].map((version) => sync(api, at(night, version))))
  assert.ok(answers.some((answer) => answer.ok))
  assert.equal(code(await sync(api, at(night, 43))), 'ok')
  assert.equal(total(api), 51)
})

test('a correction and a late bonus replace the results', async () => {
  const api = setup()
  const night = raceAll(started(24))
  await sync(api, at(night, 40))
  const [a, b] = heatRiders(getHeat(night, 'r4h01'))
  const fixed = setBonus(correctResult(night, 'r4h01', { winner: b, second: a }), a, { points: 1, reason: 'Costume' })
  assert.equal(code(await sync(api, at(fixed, 41))), 'ok')
  const row = (id: string) => resultsOf(api)!.find((r) => r.player._ref === id)
  assert.partialDeepStrictEqual(row(b), { points: 7, place: 1 })
  assert.partialDeepStrictEqual(row(a), { points: 6, place: 2, bonusPoints: 1, bonusReason: 'Costume' })
  assert.equal(total(api), 51)
})

test('points corrected in the Studio aren’t overwritten without asking', async () => {
  const api = setup()
  const night = raceAll(started(24))
  await sync(api, at(night, 40))
  const doc = api.docs.get('event1')!
  doc.results[0].points = 6
  api.put(doc)
  const stopped = (await sync(api, at(setBonus(night, 'p01', { points: 1 }), 41))) as Failure
  assert.equal(stopped.code, 'foreign-heats')
  assert.equal(resultsOf(api)![0].points, 6)
})

test('a season with typed totals gets the heats but no results', async () => {
  for (const series of [{ name: 'Most Wanted' }, { name: 'Renamed', carriedFrom: 'efScore' as const }]) {
    const api = setup()
    api.series = series
    assert.equal(code(await sync(api, at(raceAll(started(24)), 40))), 'ok')
    assert.equal(resultsOf(api), undefined)
    assert.ok(api.docs.get('event1')!.heats[0].winner)
  }
})

test('the schema refuses bad input', () => {
  const night = race(started(16), 'r1h01')
  const bad = (change: (n: any) => void) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    const copy = structuredClone(night)
    change(copy)
    return !nightSchema.safeParse(copy).success
  }
  assert.ok(nightSchema.safeParse(night).success)
  assert.ok(bad((n) => { n.extra = 1 }))
  assert.ok(bad((n) => { n.riders[0].id = 'drafts.p01' }))
  assert.ok(bad((n) => { n.riders[0].name = 'x'.repeat(500) }))
  assert.ok(bad((n) => { n.heats[0].slots[0].from = 'r3h99' }))
  assert.ok(bad((n) => { n.rules.places = [7, 5, 1e9] }))
  assert.ok(bad((n) => { n.bonuses.p01 = { points: 'lots' } }))
  assert.ok(bad((n) => { n.bonuses.stranger = { points: 1, reason: null } }))
  assert.ok(bad((n) => { n.corrections.p01 = -1 }))
  assert.ok(!syncRequest.safeParse({ deviceId: PHONE, night: { ...night, event: null } }).success)
  assert.ok(!syncRequest.safeParse({ deviceId: PHONE, night: { ...night, id: 'another' } }).success)
})

test('tells conflicts, refusals and outages apart', async () => {
  const respond = (status: number) => createSanityApi({
    projectId: 'x', dataset: 'y', token: 't', fetch: async () => new Response('{"result":1}', { status }),
  })
  assert.equal(await respond(200).query('1'), 1)
  await assert.rejects(respond(409).mutate([]), SanityConflict)
  await assert.rejects(respond(503).mutate([]), SanityUnavailable)
  await assert.rejects(respond(403).mutate([]), SanityRefused)
  const dead = createSanityApi({ projectId: 'x', dataset: 'y', fetch: async () => { throw new TypeError('network') } })
  await assert.rejects(dead.query('1'), SanityUnavailable)
})
