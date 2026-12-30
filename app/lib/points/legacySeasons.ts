import type { LegacyField } from './types.ts'

/**
 * The seasons that were typed by hand into one field each on `player`, newest first. They show up
 * like this until their totals are moved to `carriedOver` on a series (scripts/carry-over-points.ts).
 * Once all three are, this file and the fallback in standings.ts can go.
 */
export const LEGACY_SEASONS: {
  field: LegacyField
  key: string
  name: string
  /** Roughly, to sort it among the series. */
  startDate: string
  /** What its series may be called in the Studio. */
  seriesNames: string[]
}[] = [
  { field: 'mwScore', key: 'most-wanted', name: 'Most Wanted', startDate: '2026-04-01', seriesNames: ['Most Wanted'] },
  { field: 'efScore', key: 'empire-fall', name: 'Empire Fall', startDate: '2025-09-01', seriesNames: ['Empire Fall', 'Empire Fall 2025'] },
  { field: 'score', key: 'season-1', name: 'Season 1', startDate: '2025-03-01', seriesNames: ['Season 1', 'NYC Spring 2025'] },
]
