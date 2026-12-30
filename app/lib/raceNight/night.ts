import { resolveRules } from '../points/scoring.ts'
import type { Bonus, SeriesRules } from '../points/types.ts'
import { buildHeats, riderCountProblem } from './bracket.ts'
import { RaceError, type Heat, type Night, type NightEvent, type Rider, type RiderId, type Slot } from './types.ts'

// Every change to a race night. Each function takes a night and returns a new
// one, or the same object when there's nothing to do (a double tap, say).

export function createNight(id: string, event: NightEvent | null, now: number, rules?: SeriesRules | null): Night {
  return {
    schema: 1,
    id,
    event,
    phase: 'register',
    riders: [],
    draw: [],
    heats: [],
    withdrawn: [],
    rules: resolveRules(rules),
    bonuses: {},
    corrections: {},
    seq: 0,
    version: 1,
    updatedAt: now,
  }
}

export const heatRiders = (heat: Heat): RiderId[] => heat.slots.flatMap((slot) => (slot.rider ? [slot.rider] : []))

const findHeat = (night: Night, id: string): Heat => {
  const heat = night.heats.find((h) => h.id === id)
  if (!heat) throw new RaceError('That heat isn’t in this bracket.')
  return heat
}

const withHeat = (night: Night, heat: Heat): Night => ({
  ...night,
  heats: night.heats.map((h) => (h.id === heat.id ? heat : h)),
})

const isWithdrawn = (night: Night, rider: RiderId) => night.withdrawn.includes(rider)

// ---- Registration and draw ----

export function addRider(night: Night, rider: Rider): Night {
  if (night.phase === 'racing') throw new RaceError('Racing has started, so registration is closed.')
  if (night.riders.some((r) => r.id === rider.id)) return night
  // A late rider joins the end of the draw, so pairs already made stay put.
  const draw = night.phase === 'draw' ? [...night.draw, rider.id] : night.draw
  return { ...night, riders: [...night.riders, rider], draw }
}

export function removeRider(night: Night, id: RiderId): Night {
  if (night.phase === 'racing') throw new RaceError('Racing has started. Mark them as dropped out instead.')
  return {
    ...night,
    riders: night.riders.filter((r) => r.id !== id),
    draw: night.draw.filter((r) => r !== id),
    bonuses: without(night.bonuses, id),
    corrections: without(night.corrections, id),
  }
}

const without = <T>(byRider: Record<RiderId, T>, id: RiderId): Record<RiderId, T> =>
  Object.fromEntries(Object.entries(byRider).filter(([key]) => key !== id))

/** Gives a rider a bonus at any time of the night, or takes it away with null. */
export function setBonus(night: Night, id: RiderId, bonus: Bonus | null): Night {
  if (!night.riders.some((r) => r.id === id)) return night
  const rest = without(night.bonuses, id)
  if (!bonus?.points) return id in night.bonuses ? { ...night, bonuses: rest } : night
  const reason = bonus.reason?.trim() || null
  const now = night.bonuses[id]
  if (now?.points === bonus.points && now.reason === reason) return night
  return { ...night, bonuses: { ...rest, [id]: { points: bonus.points, reason } } }
}

/** Sets a rider's race points by hand. Null goes back to the ones from the heats. */
export function setCorrection(night: Night, id: RiderId, points: number | null): Night {
  if (!night.riders.some((r) => r.id === id) || (night.corrections[id] ?? null) === points) return night
  const rest = without(night.corrections, id)
  return { ...night, corrections: points === null ? rest : { ...rest, [id]: points } }
}

/** Letters and digits only, so "Zoë  B." and "zoe b" count as the same name. */
export const nameKey = (name: string | null | undefined) =>
  (name ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')

/** People already known by this name or nickname. */
export function sameName<T extends Pick<Rider, 'name' | 'nickname'>>(people: T[], name: string): T[] {
  const key = nameKey(name)
  return key ? people.filter((p) => nameKey(p.name) === key || nameKey(p.nickname) === key) : []
}

export function setDraw(night: Night, draw: RiderId[]): Night {
  if (night.phase === 'racing') throw new RaceError('Racing has started, so the draw is locked.')
  const same = draw.length === night.riders.length && night.riders.every((r) => draw.includes(r.id))
  if (!same) throw new RaceError('The draw doesn’t match who’s registered. Shuffle again.')
  return { ...night, phase: 'draw', draw }
}

export const backToRegister = (night: Night): Night =>
  night.phase === 'draw' ? { ...night, phase: 'register' } : night

export function startRacing(night: Night): Night {
  if (night.phase === 'racing') return night
  const problem = riderCountProblem(night.draw.length)
  if (problem) throw new RaceError(problem)
  return { ...night, phase: 'racing', heats: buildHeats(night.draw), withdrawn: [] }
}

/** Back to the draw, for a late rider. Only while nothing has been raced. */
export function unstart(night: Night): Night {
  if (night.phase !== 'racing') return night
  if (night.heats.some((h) => h.result || h.run)) {
    throw new RaceError('A heat has already been run, so the draw is locked.')
  }
  return { ...night, phase: 'draw', heats: [], withdrawn: [] }
}

// ---- Who is in, who is out ----

/** Every heat feeding this one has been decided, so its riders are known. */
export const sourcesDecided = (night: Night, heat: Heat) =>
  heat.slots.every((slot) => !slot.from || findHeat(night, slot.from).result)

export const isReady = (night: Night, heat: Heat) => !heat.result && sourcesDecided(night, heat)

/** Heats that can be run now, in running order. */
export const readyHeats = (night: Night) => night.heats.filter((heat) => isReady(night, heat))

export const nextHeat = (night: Night): Heat | null =>
  night.heats.find((h) => h.run && !h.result) ?? readyHeats(night)[0] ?? null

export const isFinished = (night: Night) => night.heats.length > 0 && night.heats.every((h) => h.result)

/** Did they lose the last heat they raced before this one? */
function wasOutBefore(night: Night, rider: RiderId, heat: Heat): boolean {
  const before = heat.result?.seq ?? Infinity
  let last: Heat | null = null
  for (const h of night.heats) {
    if (h.id === heat.id || !h.result || h.result.seq >= before || !heatRiders(h).includes(rider)) continue
    if (!last?.result || h.result.seq > last.result.seq) last = h
  }
  return Boolean(last?.result && last.result.winner !== rider)
}

const inOpenHeat = (night: Night, rider: RiderId) =>
  night.heats.some((h) => !h.result && heatRiders(h).includes(rider))

/**
 * Eliminated riders who could come back for this heat, best suggestion first:
 * fewest second chances so far, then fastest laps tonight, then longest rest.
 */
export function redemptionPool(night: Night, heatId: string): RiderId[] {
  const heat = findHeat(night, heatId)
  const stats = new Map(
    night.riders.map(({ id }) => {
      let redeemed = 0
      let best = Infinity
      let lastSeq = 0
      for (const h of night.heats) {
        if (!heatRiders(h).includes(id)) continue
        if (h.slots.some((s) => s.rider === id && s.redemption)) redeemed++
        if (h.result) lastSeq = Math.max(lastSeq, h.result.seq)
        const times = h.run?.laps.filter((lap) => lap.riderId === id) ?? []
        if (h.run && times.length) best = Math.min(best, (times.at(-1)!.at - h.run.startedAt) / times.length)
      }
      return [id, { redeemed, best, lastSeq }]
    }),
  )
  return night.riders
    .map((r) => r.id)
    .filter((id) => !isWithdrawn(night, id) && !inOpenHeat(night, id) && wasOutBefore(night, id, heat))
    .sort((a, b) => {
      const [x, y] = [stats.get(a)!, stats.get(b)!]
      return x.redeemed - y.redeemed || (x.best === y.best ? 0 : x.best - y.best) || x.lastSeq - y.lastSeq
    })
}

/** Places in a ready heat that nobody still racing needs. */
export const openPlaces = (night: Night, heat: Heat): number[] =>
  isReady(night, heat) ? heat.slots.flatMap((slot, i) => (slot.rider ? [] : [i])) : []

export function fillWithRedemption(night: Night, heatId: string, place: number, rider: RiderId): Night {
  const heat = findHeat(night, heatId)
  if (heat.run) throw new RaceError('This heat is already running.')
  const slot = heat.slots[place]
  if (!slot || !isReady(night, heat) || (slot.rider && !slot.redemption)) {
    throw new RaceError('That place isn’t free.')
  }
  if (slot.rider === rider) return night
  if (!redemptionPool(night, heatId).includes(rider)) {
    throw new RaceError('Redemption is only for riders who are already out.')
  }
  return withHeat(night, replaceSlot(heat, place, { ...slot, rider, redemption: true }))
}

export function clearRedemption(night: Night, heatId: string, place: number): Night {
  const heat = findHeat(night, heatId)
  if (heat.run || heat.result || !heat.slots[place]?.redemption) return night
  return withHeat(night, replaceSlot(heat, place, { ...heat.slots[place], rider: null, redemption: false }))
}

const replaceSlot = (heat: Heat, place: number, slot: Slot): Heat => ({
  ...heat,
  slots: heat.slots.map((s, i) => (i === place ? slot : s)),
})

// ---- Dropping out ----

/** Takes a rider out for the night. Their place can go to redemption or be a walkover. */
export function withdrawRider(night: Night, rider: RiderId): Night {
  if (night.phase !== 'racing') return removeRider(night, rider)
  const heat = night.heats.find((h) => !h.result && heatRiders(h).includes(rider))
  // Someone who left is back in the lineup when a heat they raced is run again.
  if (!heat && isWithdrawn(night, rider)) return night
  if (heat?.run) throw new RaceError('Their heat is running. Mark them DNF, or restart the heat first.')
  const withdrawn = [...new Set([...night.withdrawn, rider])]
  // Already out: just stop offering them for redemption.
  if (!heat) return { ...night, withdrawn }
  const place = heat.slots.findIndex((s) => s.rider === rider)
  const slot = heat.slots[place]
  return {
    ...withHeat(night, replaceSlot(heat, place, {
      ...slot,
      rider: null,
      redemption: false,
      // The place was never a redemption rider's own, so it's simply open again.
      dropped: slot.redemption ? slot.dropped : [...slot.dropped, rider],
    })),
    withdrawn,
  }
}

/** Undoes a dropout. They get their place back if the heat hasn't been run. */
export function reinstateRider(night: Night, rider: RiderId): Night {
  if (!isWithdrawn(night, rider)) return night
  const next = { ...night, withdrawn: night.withdrawn.filter((id) => id !== rider) }
  const heat = next.heats.find((h) => !h.result && !h.run && h.slots.some((s) => s.dropped.includes(rider)))
  if (!heat) {
    // The heat went ahead without them. They can only return if they're out by a loss.
    const lost = next.heats.some((h) => h.result && h.result.winner !== rider && heatRiders(h).includes(rider))
    if (!lost) throw new RaceError('Their heat has already been decided without them.')
    return next
  }
  const place = heat.slots.findIndex((s) => s.dropped.includes(rider))
  const slot = heat.slots[place]
  const theirs = slot.from
    ? findHeat(next, slot.from).result?.winner === rider
    : next.draw[(heat.round - 1) * 2 + place] === rider
  return settle(withHeat(next, replaceSlot(heat, place, {
    ...slot, rider, redemption: !theirs, dropped: slot.dropped.filter((id) => id !== rider),
  })))
}

// ---- Results ----

export interface Outcome {
  winner: RiderId | null
  second?: RiderId | null
}

function checkOutcome(night: Night, heat: Heat, { winner, second }: Outcome) {
  const riders = heatRiders(heat)
  const isFinal = heat.id === night.heats.at(-1)?.id
  if (winner && !riders.includes(winner)) throw new RaceError('The winner has to be one of the riders in the heat.')
  if (!winner && isFinal) throw new RaceError('The final needs a winner.')
  if (riders.length === 3 && (!second || second === winner || !riders.includes(second))) {
    throw new RaceError('Pick who came second.')
  }
}

/** Records a result and moves the winner on. A heat that's already decided is left alone. */
export function confirmHeat(night: Night, heatId: string, outcome: Outcome, now: number): Night {
  const heat = findHeat(night, heatId)
  if (heat.result) return night
  if (!isReady(night, heat)) throw new RaceError('The heats before this one aren’t finished.')
  checkOutcome(night, heat, outcome)
  const riders = heatRiders(heat)
  const seq = night.seq + 1
  return settle({
    ...withHeat(night, {
      ...heat,
      result: {
        winner: outcome.winner,
        second: riders.length === 3 ? (outcome.second ?? null) : null,
        walkover: riders.length < 2,
        seq,
        confirmedAt: now,
      },
    }),
    seq,
  })
}

/** For a short night or a long course. The heat can't have started. */
export function setLaps(night: Night, heatId: string, laps: number): Night {
  const heat = findHeat(night, heatId)
  if (heat.run || heat.result || laps < 1 || laps > 20) return night
  return withHeat(night, { ...heat, laps })
}

export function setRun(night: Night, heatId: string, run: Heat['run']): Night {
  const heat = findHeat(night, heatId)
  return heat.result || heat.run === run ? night : withHeat(night, { ...heat, run })
}

/** Changes who won. Later heats that depended on the old result are cleared. */
export function correctResult(night: Night, heatId: string, outcome: Outcome): Night {
  const heat = findHeat(night, heatId)
  if (!heat.result) return night
  checkOutcome(night, heat, outcome)
  const second = heatRiders(heat).length === 3 ? (outcome.second ?? null) : null
  if (heat.result.winner === outcome.winner && heat.result.second === second) return night
  return settle(withHeat(night, { ...heat, result: { ...heat.result, winner: outcome.winner, second } }))
}

/** Wipes a heat's time and result so it can be run again. */
export function reopenHeat(night: Night, heatId: string): Night {
  const heat = findHeat(night, heatId)
  if (!heat.result && !heat.run) return night
  return settle(withHeat(night, { ...heat, result: null, run: null }))
}

/** Heats other than `heatId` that were raced or running before a change and aren't after it. */
export function clearedHeats(before: Night, after: Night, heatId: string): Heat[] {
  return before.heats.filter((heat) => {
    if (heat.id === heatId || !(heat.result || heat.run)) return false
    const now = after.heats.find((h) => h.id === heat.id)
    return !now?.result && !now?.run
  })
}

/**
 * Makes later heats agree with earlier results after a change. A heat whose
 * riders are no longer right loses its result, which can in turn undo the heats
 * it feeds, so this repeats until nothing moves. Everything else is untouched.
 */
function settle(night: Night): Night {
  let current = night
  // Each pass that changes something clears a heat or empties a place, so it ends quickly.
  for (let pass = 0; pass <= night.heats.length * 4; pass++) {
    const broken = findBroken(current)
    if (!broken) return current
    current = withHeat(current, broken)
  }
  throw new RaceError('The bracket couldn’t be updated. Nothing was changed.')
}

function findBroken(night: Night): Heat | null {
  for (const heat of night.heats) {
    for (const [place, slot] of heat.slots.entries()) {
      const fixed = fixSlot(night, heat, slot)
      if (fixed !== slot) {
        // Filling a place that was waiting for its feeder isn't a change of riders.
        const reset = { ...replaceSlot(heat, place, fixed), run: null, result: null }
        return reset
      }
    }
  }
  return null
}

function fixSlot(night: Night, heat: Heat, slot: Slot): Slot {
  if (slot.from) {
    const source = findHeat(night, slot.from).result
    const winner = source?.winner ?? null
    const theirs = winner !== null && (slot.rider === winner || slot.dropped.includes(winner))
    const free = source !== null && winner === null && (slot.rider === null || slot.redemption)
    // A heat that went ahead with this place empty isn't waiting: it was decided on the old result.
    const waiting = source === null && !heat.result && !heat.run && slot.rider === null && slot.dropped.length === 0
    if (!theirs && !free && !waiting) {
      const gone = winner !== null && isWithdrawn(night, winner)
      return { ...slot, rider: gone ? null : winner, redemption: false, dropped: gone ? [winner] : [] }
    }
  }
  if (slot.redemption && slot.rider) {
    const { rider } = slot
    const elsewhere =
      !heat.result &&
      night.heats.some((h) => h.id !== heat.id && !h.result && comesBefore(h, heat) && heatRiders(h).includes(rider))
    if (elsewhere || !wasOutBefore(night, rider, heat)) return { ...slot, rider: null, redemption: false }
  }
  return slot
}

const comesBefore = (a: Heat, b: Heat) => a.level < b.level || (a.level === b.level && a.round < b.round)

// ---- Checks ----

/**
 * What's wrong with a night that arrived from somewhere else, or null. The
 * server runs this before saving, so a broken or made-up bracket is refused.
 */
export function nightProblem(night: Night): string | null {
  const ids = night.riders.map((r) => r.id)
  if (new Set(ids).size !== ids.length) return 'A rider is registered twice.'
  if (![...Object.keys(night.bonuses), ...Object.keys(night.corrections)].every((id) => ids.includes(id))) {
    return 'There are points for a rider who isn’t registered.'
  }
  if (night.phase !== 'racing') return night.heats.length ? 'There are heats before the start.' : null

  if (night.draw.length !== ids.length || !ids.every((id) => night.draw.includes(id))) {
    return 'The draw doesn’t match the riders.'
  }
  if (riderCountProblem(ids.length)) return riderCountProblem(ids.length)

  const expected = buildHeats(night.draw)
  if (expected.length !== night.heats.length) return 'The bracket is the wrong size.'
  const seqs = night.heats.flatMap((h) => (h.result ? [h.result.seq] : []))
  if (new Set(seqs).size !== seqs.length) return 'Two heats were decided at once.'

  for (const [i, heat] of night.heats.entries()) {
    const plan = expected[i]
    if (heat.id !== plan.id || heat.level !== plan.level || heat.round !== plan.round) return 'A heat is out of order.'
    if (heat.slots.length !== plan.slots.length) return `Heat ${heat.id} has the wrong number of places.`
    const riders = heatRiders(heat)
    if (new Set(riders).size !== riders.length) return `Heat ${heat.id} has the same rider twice.`
    if (!riders.every((id) => ids.includes(id))) return `Heat ${heat.id} has a rider who isn’t registered.`
    for (const [place, slot] of heat.slots.entries()) {
      const drawn = plan.slots[place].rider
      if (slot.from !== plan.slots[place].from) return `Heat ${heat.id} is fed by the wrong heat.`
      if (!slot.from && !slot.redemption && slot.rider && slot.rider !== drawn) {
        return `Heat ${heat.id} doesn’t match the draw.`
      }
    }
    if (heat.result) {
      if (!sourcesDecided(night, heat)) return `Heat ${heat.id} was decided too early.`
      try {
        checkOutcome(night, heat, heat.result)
      } catch (error) {
        return (error as Error).message
      }
    }
  }
  return findBroken(night) ? 'The bracket doesn’t add up.' : null
}
