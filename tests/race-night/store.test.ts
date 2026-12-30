import assert from 'node:assert/strict'
import { test } from 'node:test'
import { correctResult, heatRiders, reopenHeat } from '../../app/lib/raceNight/night'
import { nightSchema, syncRequest } from '../../app/lib/raceNight/schema'
import {
  createSanityApi, SanityConflict, SanityRefused, SanityUnavailable, type Mutation, type SanityApi,
} from '../../app/lib/raceNight/server/sanityApi'
import { openRace, seasonPoints, syncNight, type Failure, type PointsDone } from '../../app/lib/raceNight/server/store'
import type { Night } from '../../app/lib/raceNight/types'
import { getHeat, ids, race, raceAll, started } from './helpers'

type Doc = Record<string, any> & { _id: string; _rev: string } // eslint-disable-line @typescript-eslint/no-explicit-any

/** Just enough Sanity to check revisions, transactions and lost answers. */
class FakeSanity implements SanityApi {
  docs = new Map<string, Doc>()
  series = 'Most Wanted'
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
        event: event && { ...event, heats: event.heats ?? null, series: this.series },
        race: get(params.raceId),
        draft: this.docs.has(params.draftId as string),
      } as T
    }
    const players = (params.ids as string[]).flatMap((id) => get(id) ?? [])
    if (groq.endsWith('._id')) return players.map((p) => p._id) as T
    const field = /"score": (\w+)/.exec(groq)![1]
    return players.map((p) => ({ _id: p._id, _rev: p._rev, name: p.name, score: p[field] ?? null })) as T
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
        const { id, ifRevisionID, set, setIfMissing, inc } = mutation.patch
        const doc = next.get(id)
        if (!doc) throw new SanityConflict()
        if (ifRevisionID && ifRevisionID !== doc._rev) throw new SanityConflict()
        Object.assign(doc, set)
        for (const [k, v] of Object.entries(setIfMissing ?? {})) doc[k] ??= v
        for (const [k, v] of Object.entries(inc ?? {})) doc[k] += v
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
  for (const id of ids(riders)) api.put({ _id: id, _type: 'player', name: id, mwScore: 10 })
  return api
}

const at = (night: Night, version: number): Night => ({ ...night, version })
const sync = (api: SanityApi, night: Night, extra: Record<string, unknown> = {}, deviceId = PHONE) =>
  syncNight(api, syncRequest.parse({ deviceId, night, ...extra }), NOW)
const points = (api: SanityApi, version: number, confirm?: string) =>
  seasonPoints(api, { eventId: 'event1', deviceId: PHONE, version, ...(confirm ? { confirm } : {}) }, NOW)

const code = (result: { ok: true } | Failure) => (result.ok ? 'ok' : result.code)
const total = (api: FakeSanity) => ids(24).reduce((sum, id) => sum + (api.docs.get(id)?.mwScore ?? 0), 0)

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

test('adds season points exactly once, even when tapped twice or cut off', async () => {
  const api = setup()
  await sync(api, at(raceAll(started(24)), 40))
  const preview = (await points(api, 40)) as PointsDone
  assert.equal(preview.added, false)
  assert.equal(total(api), 240)
  api.loseAnswer = true
  await assert.rejects(points(api, 40, preview.plan.id), SanityUnavailable)
  const [a, b] = await Promise.all([points(api, 40, preview.plan.id), points(api, 40, preview.plan.id)])
  assert.ok(a.ok && a.added && b.ok && b.added)
  assert.equal(total(api), 240 + 12 + 12 + 9 + 18)
})

test('two phones’ worth of taps at the same instant still add once', async () => {
  const api = setup()
  await sync(api, at(raceAll(started(24)), 40))
  const { plan } = (await points(api, 40)) as PointsDone
  const results = await Promise.all([1, 2, 3].map(() => points(api, 40, plan.id)))
  assert.ok(results.every((r) => r.ok && r.added))
  assert.equal(total(api), 291)
})

test('a correction moves only the difference', async () => {
  const api = setup()
  const night = raceAll(started(24))
  await sync(api, at(night, 40))
  await points(api, 40, ((await points(api, 40)) as PointsDone).plan.id)
  const [a, b, c] = heatRiders(getHeat(night, 'r4h01'))
  const before = [a, b, c].map((id) => api.docs.get(id)!.mwScore)
  await sync(api, at(correctResult(night, 'r4h01', { winner: b, second: a }), 41))
  const { plan, added } = (await points(api, 41)) as PointsDone
  assert.equal(added, false)
  assert.deepEqual(plan.lines.filter((l) => l.delta).map((l) => l.delta).sort(), [-1, 1])
  assert.equal(code(await points(api, 41, plan.id)), 'ok')
  assert.deepEqual([a, b, c].map((id, i) => api.docs.get(id)!.mwScore - before[i]), [-1, 1, 0])
  assert.equal(total(api), 291)
})

test('won’t add points the organizer hasn’t seen, or before the end', async () => {
  const api = setup()
  const night = raceAll(started(24))
  await sync(api, at(night, 40))
  const { plan } = (await points(api, 40)) as PointsDone
  api.put({ ...api.docs.get('p01')!, mwScore: 99 })
  const changed = (await points(api, 40, plan.id)) as Failure
  assert.equal(changed.code, 'plan-changed')
  assert.equal(changed.plan!.lines.find((l) => l.rider === 'p01')!.current, 99)
  assert.equal(code(await points(api, 39)), 'not-synced')
  await sync(api, at(reopenHeat(night, 'r4h01'), 41))
  assert.equal(code(await points(api, 41)), 'not-finished')
})

test('a series without a season field shows points but adds nothing', async () => {
  const api = setup()
  api.series = 'Home for the Holidays'
  await sync(api, at(raceAll(started(24)), 40))
  const { plan } = (await points(api, 40)) as PointsDone
  assert.equal(plan.field, null)
  assert.equal(plan.lines.reduce((sum, l) => sum + l.points, 0), 51)
  const result = await points(api, 40, plan.id)
  assert.ok(result.ok && !result.added)
  assert.equal(api.writes, 1)
})

test('points already added to one season aren’t moved to another', async () => {
  const api = setup()
  await sync(api, at(raceAll(started(24)), 40))
  await points(api, 40, ((await points(api, 40)) as PointsDone).plan.id)
  api.series = 'Empire Fall'
  assert.equal(code(await points(api, 40)), 'field-changed')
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
  assert.ok(bad((n) => { n.points.final = [7, 6, 1e9] }))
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
