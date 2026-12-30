import type { PointsTable } from './types'

/**
 * PROVISIONAL. Round points match the results already on the site. The final's
 * 7/6/5 is a best guess from season totals and still needs the organizer's OK.
 * They can also change the table for one night in the app.
 */
export const PROVISIONAL_POINTS: PointsTable = {
  rounds: [1, 2, 3],
  final: [7, 6, 5],
}

export const SCORE_FIELDS = ['mwScore', 'efScore', 'score'] as const
export type ScoreField = (typeof SCORE_FIELDS)[number]

/**
 * Which player field holds each series' season total. A series that isn't here
 * still shows the night's points, but they can't be added to a season total.
 *
 * For a new season: add a number field to cms/schemaTypes/player.tsx, add its
 * name to SCORE_FIELDS, then map the series name here.
 */
const SERIES_SCORE_FIELD: Record<string, ScoreField> = {
  'most wanted': 'mwScore',
  'empire fall': 'efScore',
  // Assumed: the Studio calls this field "Season 1 Score".
  'nyc spring 2025': 'score',
}

export function scoreFieldFor(series: string | null | undefined): ScoreField | null {
  const key = series?.trim().toLowerCase().replace(/\s+/g, ' ')
  if (!key || !Object.hasOwn(SERIES_SCORE_FIELD, key)) return null
  return SERIES_SCORE_FIELD[key]
}

/** Two laps in round 1 and one more each round. The final is always 4. */
export const FINAL_LAPS = 4
export const lapsForLevel = (level: number, isFinal: boolean) => (isFinal ? FINAL_LAPS : level + 1)
