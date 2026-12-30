// Plain data in and out: nothing in this folder knows about Sanity, React or Next, so the site,
// the race night app, the scripts and the tests all use the same code.

export interface PointsRules {
  showUp: number
  perWin: number
  /** Added for a place in the final, best first. A place that isn't listed adds nothing. */
  places: number[]
  defaultBonus: number
}

/** Points rules as they come from the Studio, where every field is optional. */
export type SeriesRules = { [K in keyof PointsRules]?: PointsRules[K] | null }

export interface ScoredHeat {
  level?: number | null
  round?: number | null
  redemption?: boolean | null
  /** Player ids. */
  players: string[]
  winner?: string | null
  /** Only written down for a final of three. */
  second?: string | null
  /** It was raced, but nobody won, so everyone in it is out. */
  nobodyWon?: boolean
  /** When it was raced, if that wasn't in the order of the bracket. */
  order?: number
}

export type Place = 1 | 2 | 3

export interface Bonus {
  points: number
  reason?: string | null
}

/** One rider's row in `event.results`. */
export interface RiderResult {
  playerId: string
  /** For the race itself, without the bonus. */
  points: number
  place: Place | null
  bonusPoints: number
  bonusReason: string | null
}

export interface CarriedPoints {
  playerId: string | null
  points: number | null
}

/** The hand-typed fields on `player` that carriedOver replaces. */
export type LegacyField = 'mwScore' | 'efScore' | 'score'

export type LegacyPlayer = { _id: string } & { [K in LegacyField]?: number | null }

export interface StandingsSeries {
  _id: string
  name: string | null
  startDate: string | null
  slug?: string | null
  /** The old field its carried-over totals came from. Set by the migration script. */
  carriedFrom?: LegacyField | null
  carriedOver?: CarriedPoints[] | null
  races?: ({ _id: string; date?: string | null; results?: (Partial<RiderResult> | null)[] | null } | null)[] | null
}

export interface Standing {
  playerId: string
  points: number
  /** Riders on the same points share a rank, and the next one down is one lower. */
  rank: number
}

export interface SeasonStandings {
  /** Used in the address of its leaderboard. */
  key: string
  /** Null for a season that only exists in the old fields. */
  seriesId: string | null
  name: string
  startDate: string | null
  /** Best first. Riders without points are left out. */
  riders: Standing[]
}

export interface Standings {
  /** Seasons with points, newest first. */
  seasons: SeasonStandings[]
  /** Every season added up. */
  career: Standing[]
  /** Everything still comes from the old fields: no migration, and no race with results yet. */
  legacyOnly: boolean
}

/** One rider's line in one season. */
export interface SeasonPoints {
  key: string
  name: string
  points: number
  rank: number | null
}
