import { hash } from './sanityHeats.ts'

/** Refresh an event page from a bit before its start until well after it. */
export const LIVE_BEFORE_MS = 3 * 60 * 60 * 1000
export const LIVE_AFTER_MS = 10 * 60 * 60 * 1000

export const isLiveWindow = (startsAt: number | null, now: number) =>
  startsAt !== null && now > startsAt - LIVE_BEFORE_MS && now < startsAt + LIVE_AFTER_MS

type HeatLike = {
  level?: number | null
  round?: number | null
  players?: ({ _id?: string | null } | null)[] | null
  winner?: { _id?: string | null } | null
} | null

/** Identifies the results a page is showing, so it can tell when newer ones are out. */
export const shownResults = (heats: HeatLike[] | null | undefined): string =>
  hash(
    JSON.stringify(
      (heats ?? []).map((h) => [
        h?.level ?? 0,
        h?.round ?? 0,
        (h?.players ?? []).flatMap((p) => p?._id ?? []),
        h?.winner?._id ?? '',
      ]),
    ),
  )
