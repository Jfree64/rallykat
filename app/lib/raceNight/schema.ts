import { z } from 'zod'
import { MAX_RIDERS } from './bracket.ts'
import { nightProblem } from './night.ts'
import type { Night } from './types.ts'

// Everything the browser sends is checked here before the server acts on it.

// Sanity's document ids, without the dot that would make a player private.
const riderId = z.string().regex(/^[A-Za-z0-9_-]{1,100}$/)
export const eventId = z.string().regex(/^[A-Za-z0-9_-]{1,100}$/)
export const deviceId = z.string().regex(/^[A-Za-z0-9-]{8,64}$/)
const heatId = z.string().regex(/^r[1-4]h\d{2}$/)
const time = z.number().int().nonnegative().max(8.64e15)
// Half points are fine. The Studio takes them too.
const pointValue = z.number().min(0).max(1000)

const rider = z.strictObject({
  id: riderId,
  name: z.string().trim().min(1).max(80),
  nickname: z.string().trim().max(80).nullable(),
  emoji: z.string().trim().max(40).nullable(),
  color: z.string().trim().max(40).nullable(),
  isNew: z.boolean().optional(),
})

const heat = z.strictObject({
  id: heatId,
  level: z.number().int().min(1).max(4),
  round: z.number().int().min(1).max(12),
  laps: z.number().int().min(1).max(20),
  slots: z
    .array(
      z.strictObject({
        rider: riderId.nullable(),
        from: heatId.nullable(),
        redemption: z.boolean(),
        dropped: z.array(riderId).max(MAX_RIDERS),
      }),
    )
    .min(2)
    .max(3),
  run: z
    .strictObject({
      startedAt: time,
      laps: z.array(z.strictObject({ riderId, at: time, source: z.enum(['tap', 'timing']) })).max(60),
      dnf: z.array(riderId).max(3),
      endedAt: time.nullable(),
    })
    .nullable(),
  result: z
    .strictObject({
      winner: riderId.nullable(),
      second: riderId.nullable(),
      walkover: z.boolean(),
      seq: z.number().int().min(1).max(100000),
      confirmedAt: time,
    })
    .nullable(),
})

const nightShape = z.strictObject({
  schema: z.literal(1),
  id: eventId,
  event: z
    .strictObject({
      id: eventId,
      name: z.string().max(200),
      date: z.string().max(40).nullable(),
      emoji: z.string().max(40).nullable(),
      slug: z.string().max(200).nullable(),
      series: z.string().max(200).nullable(),
      typedTotals: z.boolean(),
    })
    .nullable(),
  phase: z.enum(['register', 'draw', 'racing']),
  // More than a bracket holds can be registered: the app says so before the start.
  riders: z.array(rider).max(60),
  draw: z.array(riderId).max(60),
  heats: z.array(heat).max(22),
  withdrawn: z.array(riderId).max(MAX_RIDERS),
  rules: z.strictObject({
    showUp: pointValue,
    perWin: pointValue,
    places: z.array(pointValue).min(1).max(10),
    defaultBonus: pointValue,
  }),
  bonuses: z.record(
    riderId,
    // A penalty is a bonus below zero.
    z.strictObject({ points: z.number().min(-1000).max(1000), reason: z.string().trim().max(60).nullable().optional() }),
  ),
  corrections: z.record(riderId, pointValue),
  seq: z.number().int().min(0).max(100000),
  version: z.number().int().min(1),
  updatedAt: time,
})

export const nightSchema: z.ZodType<Night> = nightShape.superRefine((night, ctx) => {
  const problem = nightProblem(night as Night)
  if (problem) ctx.addIssue({ code: 'custom', message: problem })
}) as unknown as z.ZodType<Night>

export const syncRequest = z.strictObject({
  deviceId,
  night: nightSchema.refine((n) => n.event !== null && n.event.id === n.id, 'Practice nights never sync.'),
  /** The organizer agreed to replace exactly these results. */
  replaceHeats: z.string().max(40).optional(),
  /** The organizer agreed to take over from exactly this copy. */
  takeOver: z.strictObject({ deviceId, version: z.number().int() }).optional(),
})
export type SyncRequest = z.infer<typeof syncRequest>
