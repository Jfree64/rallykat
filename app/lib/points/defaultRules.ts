import type { PointsRules } from './types.ts'

/**
 * How a race is scored unless its series says otherwise. To change it for one series, fill in
 * "Points rules" on the series in the Studio. To change it for every series that doesn't, edit this.
 */
export const DEFAULT_POINTS_RULES: PointsRules = {
  /** For racing at all, even in just a redemption heat. */
  showUp: 1,
  /** For each win before a rider's first loss. Redemption heats don't count. */
  perWin: 1,
  /** What 1st, 2nd and 3rd in the final get for the whole race, instead of the points above. */
  places: [7, 5, 3],
  /** What the bonus button gives. The organizer can change the number. */
  defaultBonus: 1,
}
