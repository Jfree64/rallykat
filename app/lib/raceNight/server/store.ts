import { scoreFieldFor, type ScoreField } from '../config'
import { isFinished } from '../night'
import { pointsDelta, pointsFor } from '../points'
import { decidedCount, hash, heatsFingerprint, toSanityHeats, type LooseHeat } from '../sanityHeats'
import { nightSchema, type PointsRequest, type SyncRequest } from '../schema'
import type { Night, RiderId } from '../types'
import { SanityConflict, type Mutation, type SanityApi } from './sanityApi'

// Reads and writes for race nights. Two documents are involved:
// - the event, where only `heats` is ever written
// - raceNight.<eventId>, which holds the full night. The dot in its id keeps it
//   out of unauthenticated queries, so registrations and sync state stay private.

/** Tries again after losing a race with another write. Every try re-checks everything. */
const ATTEMPTS = 3

export const raceNightId = (eventId: string) => `raceNight.${eventId}`

interface AppliedPoints {
  field: ScoreField
  at: string
  points: { _key?: string; _type?: string; rider: RiderId; points: number }[]
}

interface RaceDoc {
  _id: string
  _rev: string
  deviceId: string
  version: number
  /** Fingerprint of the heats this app last put on the event. */
  heatsPrint: string
  snapshot: string
  updatedAt: string
  applied?: AppliedPoints | null
}

interface EventDoc {
  _id: string
  _rev: string
  heats: LooseHeat[] | null
  series: string | null
}

interface Loaded {
  event: EventDoc | null
  race: RaceDoc | null
  draft: boolean
}

const LOAD = `{
  "event": *[_id == $id && _type == "event"][0]{
    _id, _rev, heats,
    "series": *[_type == "series" && !(_id in path("drafts.**")) && !(_id in path("versions.**")) && references($id)][0].name
  },
  "race": *[_id == $raceId][0]{ _id, _rev, deviceId, version, heatsPrint, snapshot, updatedAt, applied },
  "draft": defined(*[_id == $draftId][0]._id)
}`

const load = (api: SanityApi, eventId: string) =>
  api.query<Loaded>(LOAD, { id: eventId, raceId: raceNightId(eventId), draftId: `drafts.${eventId}` })

function readSnapshot(race: RaceDoc): Night | null {
  try {
    return nightSchema.parse(JSON.parse(race.snapshot))
  } catch {
    return null
  }
}

export interface OnlineRace {
  deviceId: string
  version: number
  updatedAt: string
  night: Night | null
}

const describe = (race: RaceDoc): OnlineRace => ({
  deviceId: race.deviceId,
  version: race.version,
  updatedAt: race.updatedAt,
  night: readSnapshot(race),
})

export interface Failure {
  ok: false
  code:
    | 'event-missing'
    | 'riders-missing'
    | 'foreign-heats'
    | 'other-device'
    | 'not-synced'
    | 'not-finished'
    | 'field-changed'
    | 'plan-changed'
    | 'busy'
  message: string
  /** foreign-heats: what the organizer is asked about. */
  heats?: { fingerprint: string; decided: number }
  /** other-device */
  online?: OnlineRace
  /** plan-changed */
  plan?: PointsPlan
}

const fail = (code: Failure['code'], message: string, extra: Partial<Failure> = {}): Failure => ({
  ok: false, code, message, ...extra,
})

/** Runs `attempt` again when another write got in first. */
async function retrying<T>(attempt: () => Promise<T>): Promise<T | Failure> {
  for (let i = 0; i < ATTEMPTS; i++) {
    try {
      return await attempt()
    } catch (error) {
      if (!(error instanceof SanityConflict)) throw error
    }
  }
  return fail('busy', 'This race keeps changing online. Trying again shortly.')
}

// ---- Opening a race ----

export interface RaceState {
  ok: true
  online: OnlineRace | null
  /** Results on the event that this app didn't write. */
  foreignHeats: { fingerprint: string; decided: number } | null
  /** Unpublished Studio edits, which would overwrite tonight's heats if published later. */
  hasDraft: boolean
}

export async function openRace(api: SanityApi, eventId: string): Promise<RaceState | Failure> {
  const { event, race, draft } = await load(api, eventId)
  if (!event) return fail('event-missing', 'That event isn’t published in Sanity.')
  const fingerprint = heatsFingerprint(event.heats)
  const foreign = fingerprint !== '' && fingerprint !== race?.heatsPrint
  return {
    ok: true,
    online: race ? describe(race) : null,
    foreignHeats: foreign ? { fingerprint, decided: decidedCount(event.heats) } : null,
    hasDraft: draft,
  }
}

// ---- Saving a night ----

export interface SyncDone {
  ok: true
  version: number
  /** Heats were written, so public pages need refreshing. */
  heatsWritten: boolean
  hasDraft: boolean
}

export const syncNight = (api: SanityApi, request: SyncRequest, now: Date): Promise<SyncDone | Failure> =>
  retrying(async () => {
    const { deviceId, night, takeOver, replaceHeats } = request
    const eventId = night.id
    const { event, race, draft } = await load(api, eventId)
    if (!event) return fail('event-missing', 'That event isn’t published in Sanity.')

    const snapshot = JSON.stringify(night)
    if (race) {
      // A retry of something that did get through.
      if (race.deviceId === deviceId && race.snapshot === snapshot) {
        return { ok: true, version: race.version, heatsWritten: false, hasDraft: draft }
      }
      // The same phone can also be behind, if its browser data was cleared mid-race.
      const newer = race.deviceId === deviceId && night.version > race.version
      const agreed = takeOver?.deviceId === race.deviceId && takeOver.version === race.version
      if (!newer && !agreed) {
        const who = race.deviceId === deviceId ? 'A newer copy of this race is saved online.' : 'Another phone is running this race.'
        return fail('other-device', who, { online: describe(race) })
      }
    }

    const racing = night.phase === 'racing'
    const heats = racing ? toSanityHeats(night) : null
    const target = heatsFingerprint(heats)
    const current = heatsFingerprint(event.heats)
    if (heats && current !== '' && ![target, race?.heatsPrint, replaceHeats].includes(current)) {
      return fail('foreign-heats', 'This event already has results that weren’t entered here.', {
        heats: { fingerprint: current, decided: decidedCount(event.heats) },
      })
    }

    const mutations: Mutation[] = []
    if (heats) {
      const known = new Set(
        await api.query<string[]>('*[_type == "player" && _id in $ids]._id', { ids: night.riders.map((r) => r.id) }),
      )
      const missing = night.riders.filter((r) => !r.isNew && !known.has(r.id))
      if (missing.length) {
        return fail('riders-missing', `No longer in Sanity: ${missing.map((r) => r.name).join(', ')}.`)
      }
      // New riders are created only once they're in a bracket, so a name added
      // and removed at the start line leaves nothing behind.
      for (const r of night.riders) {
        if (!r.isNew || known.has(r.id)) continue
        mutations.push({
          createIfNotExists: {
            _id: r.id,
            _type: 'player',
            name: r.name,
            // The leaderboard shows only the nickname, so it can't be blank.
            nickname: r.nickname || r.name,
            ...(r.emoji ? { emoji: r.emoji } : {}),
          },
        })
      }
      mutations.push({ patch: { id: event._id, ifRevisionID: event._rev, set: { heats } } })
    }

    const fields = {
      deviceId,
      version: night.version,
      phase: night.phase,
      riderCount: night.riders.length,
      heatsPrint: heats ? target : (race?.heatsPrint ?? ''),
      snapshot,
      updatedAt: now.toISOString(),
    }
    mutations.push(
      race
        ? { patch: { id: race._id, ifRevisionID: race._rev, set: fields } }
        : {
            create: {
              _id: raceNightId(eventId),
              _type: 'raceNight',
              // Weak, so this never stops someone deleting an event.
              event: { _type: 'reference', _ref: eventId, _weak: true },
              ...fields,
            },
          },
    )
    await api.mutate(mutations)
    return { ok: true, version: night.version, heatsWritten: racing, hasDraft: draft }
  })

// ---- Season points ----

export interface PointsLine {
  rider: RiderId
  name: string
  /** What tonight is worth. */
  points: number
  /** What tonight has already added to the season total. */
  applied: number
  delta: number
  current: number
  next: number
}

export interface PointsPlan {
  /** Identifies exactly what the organizer was shown. */
  id: string
  /** Null when this series has no season total to add to. */
  field: ScoreField | null
  series: string | null
  appliedAt: string | null
  lines: PointsLine[]
}

export interface PointsDone {
  ok: true
  plan: PointsPlan
  /** True once the season totals include tonight. */
  added: boolean
}

export const seasonPoints = (api: SanityApi, request: PointsRequest, now: Date): Promise<PointsDone | Failure> =>
  retrying(async () => {
    const { event, race } = await load(api, request.eventId)
    if (!event) return fail('event-missing', 'That event isn’t published in Sanity.')
    if (!race || race.deviceId !== request.deviceId || race.version !== request.version) {
      return fail('not-synced', 'Tonight’s results aren’t saved online yet. Wait for “Saved online”, then try again.')
    }
    const night = readSnapshot(race)
    if (!night) return fail('not-synced', 'The saved copy of tonight couldn’t be read. Change something and let it save again.')
    if (!isFinished(night)) return fail('not-finished', 'Finish every heat first.')

    const field = scoreFieldFor(event.series)
    const applied = race.applied ?? null
    // Moving points from one season to another needs a person to look at it.
    if (applied && applied.field !== field) {
      return fail('field-changed', `Tonight’s points were already added to “${applied.field}”. Fix the totals in Sanity.`)
    }

    const wanted = pointsFor(night).map((p) => ({ rider: p.rider, points: p.points ?? 0 }))
    const deltas = new Map(pointsDelta(wanted, applied?.points ?? []).map((d) => [d.rider, d.delta]))
    const ids = [...new Set([...wanted.map((w) => w.rider), ...deltas.keys()])]
    const players = await api.query<{ _id: string; _rev: string; name: string | null; score: number | null }[]>(
      `*[_type == "player" && _id in $ids]{ _id, _rev, name, "score": ${field ?? 'null'} }`,
      { ids },
    )
    const byId = new Map(players.map((p) => [p._id, p]))
    const gone = ids.filter((id) => !byId.has(id))
    if (gone.length) {
      const names = gone.map((id) => night.riders.find((r) => r.id === id)?.name ?? id)
      return fail('riders-missing', `No longer in Sanity: ${names.join(', ')}.`)
    }

    const lines = ids.map((id): PointsLine => {
      const player = byId.get(id)!
      const delta = deltas.get(id) ?? 0
      const current = player.score ?? 0
      return {
        rider: id,
        name: player.name ?? id,
        points: wanted.find((w) => w.rider === id)?.points ?? 0,
        applied: applied?.points.find((p) => p.rider === id)?.points ?? 0,
        delta,
        current,
        next: current + delta,
      }
    })
    const plan: PointsPlan = {
      id: hash(JSON.stringify([field, lines])),
      field,
      series: event.series,
      appliedAt: applied?.at ?? null,
      lines,
    }

    const settled = applied !== null && deltas.size === 0
    // Also where a second tap, or a retry after a lost answer, ends up.
    if (!request.confirm || !field || settled) return { ok: true, plan, added: settled }
    if (request.confirm !== plan.id) {
      return fail('plan-changed', 'The totals changed since you looked. Check them again.', { plan })
    }

    const record: AppliedPoints = {
      field,
      at: now.toISOString(),
      points: wanted.filter((w) => w.points !== 0).map((w) => ({ _key: w.rider, _type: 'appliedPoints', ...w })),
    }
    await api.mutate([
      // First, and in the same transaction: if this record has moved on, no total changes.
      { patch: { id: race._id, ifRevisionID: race._rev, set: { applied: record } } },
      ...lines
        .filter((line) => line.delta !== 0)
        .flatMap((line) => [
          { patch: { id: line.rider, ifRevisionID: byId.get(line.rider)!._rev, setIfMissing: { [field]: 0 } } },
          { patch: { id: line.rider, inc: { [field]: line.delta } } },
        ]),
    ])
    return {
      ok: true,
      added: true,
      plan: {
        ...plan,
        appliedAt: record.at,
        lines: lines.map((line) => ({ ...line, applied: line.points, delta: 0, current: line.next })),
      },
    }
  })
