import { hasTypedTotals } from '../../points/standings.ts'
import type { StandingsSeries } from '../../points/types.ts'
import { isFinished } from '../night.ts'
import { nightResults } from '../results.ts'
import {
  decidedCount, raceFingerprint, toSanityHeats, toSanityResults, type LooseHeat, type LooseResult,
} from '../sanityHeats.ts'
import { nightSchema, type SyncRequest } from '../schema.ts'
import type { Night } from '../types.ts'
import { SanityConflict, type Mutation, type SanityApi } from './sanityApi.ts'

// Reads and writes for race nights. Two documents are involved:
// - the event, where only `heats` and `results` are ever written
// - raceNight.<eventId>, which holds the full night. The dot in its id keeps it
//   out of unauthenticated queries, so registrations and sync state stay private.

/** Tries again after losing a race with another write. Every try re-checks everything. */
const ATTEMPTS = 3

export const raceNightId = (eventId: string) => `raceNight.${eventId}`

interface RaceDoc {
  _id: string
  _rev: string
  deviceId: string
  version: number
  /** Fingerprint of the heats and results this app last put on the event. */
  heatsPrint: string
  snapshot: string
  updatedAt: string
}

interface EventDoc {
  _id: string
  _rev: string
  heats: LooseHeat[] | null
  results: LooseResult[] | null
  series: Pick<StandingsSeries, 'name' | 'carriedFrom'> | null
}

interface Loaded {
  event: EventDoc | null
  race: RaceDoc | null
  draft: boolean
}

const LOAD = `{
  "event": *[_id == $id && _type == "event"][0]{
    _id, _rev, heats, results,
    "series": *[_type == "series" && !(_id in path("drafts.**")) && !(_id in path("versions.**")) && references($id)][0]{ name, carriedFrom }
  },
  "race": *[_id == $raceId][0]{ _id, _rev, deviceId, version, heatsPrint, snapshot, updatedAt },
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
    | 'busy'
  message: string
  /** foreign-heats: what the organizer is asked about. */
  heats?: { fingerprint: string; decided: number }
  /** other-device */
  online?: OnlineRace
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
  const fingerprint = raceFingerprint(event.heats, event.results)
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
    // Points go up with the last heat, so a night that's still on isn't in the standings. They're
    // always worked out from the whole night, so sending them again, or after a fix, is harmless.
    // A season with typed totals has this race in there already.
    const results = isFinished(night) && !hasTypedTotals(event.series) ? toSanityResults(nightResults(night)) : null
    const target = raceFingerprint(heats, results)
    const current = raceFingerprint(event.heats, event.results)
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
      mutations.push({
        patch: {
          id: event._id,
          ifRevisionID: event._rev,
          set: { heats, ...(results && { results }) },
          // A heat was reopened, so the night isn't over after all.
          ...(!results && event.results && { unset: ['results'] }),
        },
      })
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
